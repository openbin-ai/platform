package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.blog.dto.BlogFeedPage;
import ai.openapk.core.blog.dto.BlogPostDetail;
import ai.openapk.core.blog.dto.BlogTagCount;
import ai.openapk.core.notifications.NotificationService;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import ai.openapk.core.blog.dto.BlogPostRequest;
import ai.openapk.core.blog.dto.BlogPostSummary;
import ai.openapk.core.reports.CommunityService;
import ai.openapk.core.social.FollowRepository;
import ai.openapk.core.social.ReportCommentRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Blog posts: writing that stands on its own rather than analysing a project.
 *
 * <p>Drafts are private to their author. Publishing freezes the slug and makes
 * the post readable anonymously; unpublishing hides it again but keeps the
 * slug reserved, so a post that returns doesn't come back at a different URL
 * (and someone else can't claim the old one in the meantime).
 */
@Service
public class BlogService {

    /** Feed page size. Deliberately small — the cards carry summaries. */
    private static final int FEED_LIMIT = 30;

    /** Words per minute for the reading estimate. Conventional value. */
    private static final int WPM = 220;

    private final BlogPostRepository posts;
    private final PostVoteRepository votes;
    private final ReportCommentRepository comments;

    private final BlogImageService images;
    private final NamedParameterJdbcTemplate jdbc;
    private final NotificationService notifications;
    private final FollowRepository follows;

    /** Max tags per post; more than this stops being a classification. */
    static final int MAX_TAGS = 5;
    static final int MAX_PAGE_SIZE = 50;

    public BlogService(BlogPostRepository posts, PostVoteRepository votes,
                       ReportCommentRepository comments, BlogImageService images,
                       NamedParameterJdbcTemplate jdbc, NotificationService notifications,
                       FollowRepository follows) {
        this.posts = posts;
        this.votes = votes;
        this.comments = comments;
        this.images = images;
        this.jdbc = jdbc;
        this.notifications = notifications;
        this.follows = follows;
    }

    /** Feed filters. Every field optional; see {@link #feedPage}. */
    public record FeedQuery(String sort, String window, String tag, String q,
                            boolean following, int page, int size) {}

    /**
     * The feed with filters and paging.
     *
     * <ul>
     *   <li>{@code sort=latest} (default) newest first; {@code top} by upvotes
     *       within {@code window} (week|month|year|all, default week).</li>
     *   <li>{@code q}: full-text (websearch syntax: quotes, OR, -word); ranked
     *       by relevance unless sort=top.</li>
     *   <li>{@code tag}: posts carrying that tag.</li>
     *   <li>{@code following}: only authors the viewer follows (needs a viewer).</li>
     * </ul>
     * Selects ids in SQL, then reuses {@link #summarize} so cards are built
     * one way everywhere.
     */
    @Transactional(readOnly = true)
    public BlogFeedPage feedPage(FeedQuery fq, User viewerOrNull) {
        int size = Math.max(1, Math.min(fq.size() <= 0 ? 20 : fq.size(), MAX_PAGE_SIZE));
        int page = Math.max(0, Math.min(fq.page(), 500));
        boolean top = "top".equalsIgnoreCase(fq.sort());
        String q = fq.q() == null ? "" : fq.q().strip();
        if (q.length() > 200) q = q.substring(0, 200);
        String tag = normalizeTag(fq.tag());

        var sql = new StringBuilder("SELECT p.id FROM blog_posts p WHERE p.published_at IS NOT NULL");
        var params = new MapSqlParameterSource();
        if (tag != null) {
            sql.append(" AND p.tags @> ARRAY[CAST(:tag AS text)]");
            params.addValue("tag", tag);
        }
        if (!q.isEmpty()) {
            sql.append(" AND p.search @@ websearch_to_tsquery('english', :q)");
            params.addValue("q", q);
        }
        if (fq.following()) {
            if (viewerOrNull == null) return new BlogFeedPage(List.of(), page, false);
            sql.append(" AND p.author_id IN (SELECT f.followee_id FROM follows f WHERE f.follower_id = :viewer)");
            params.addValue("viewer", viewerOrNull.getId());
        }
        if (top) {
            Duration window = switch (fq.window() == null ? "week" : fq.window().toLowerCase(Locale.ROOT)) {
                case "month" -> Duration.ofDays(30);
                case "year" -> Duration.ofDays(365);
                case "all" -> null;
                default -> Duration.ofDays(7);
            };
            if (window != null) {
                sql.append(" AND p.published_at >= :since");
                params.addValue("since", java.sql.Timestamp.from(Instant.now().minus(window)));
            }
            sql.append(" ORDER BY (SELECT count(*) FROM post_votes v WHERE v.post_id = p.id) DESC, p.published_at DESC");
        } else if (!q.isEmpty()) {
            sql.append(" ORDER BY ts_rank(p.search, websearch_to_tsquery('english', :q)) DESC, p.published_at DESC");
        } else {
            sql.append(" ORDER BY p.published_at DESC");
        }
        // One extra row tells us whether another page exists.
        sql.append(" LIMIT :limit OFFSET :offset");
        params.addValue("limit", size + 1);
        params.addValue("offset", page * size);

        List<UUID> ids = jdbc.queryForList(sql.toString(), params, UUID.class);
        boolean hasMore = ids.size() > size;
        if (hasMore) ids = ids.subList(0, size);

        Map<UUID, BlogPost> byId = new HashMap<>();
        for (BlogPost p : posts.findAllById(ids)) byId.put(p.getId(), p);
        List<BlogPost> ordered = ids.stream().map(byId::get).filter(java.util.Objects::nonNull).toList();
        return new BlogFeedPage(summarize(ordered, viewerOrNull), page, hasMore);
    }

    /** Most-used tags on published posts: the feed's tag bar. */
    @Transactional(readOnly = true)
    public List<BlogTagCount> topTags(int limit) {
        return jdbc.query(
                "SELECT t AS tag, count(*) AS n FROM blog_posts p, unnest(p.tags) AS t"
                        + " WHERE p.published_at IS NOT NULL GROUP BY t ORDER BY n DESC, t LIMIT :limit",
                new MapSqlParameterSource("limit", Math.max(1, Math.min(limit, 100))),
                (rs, i) -> new BlogTagCount(rs.getString("tag"), rs.getLong("n")));
    }

    // ─── reads ──────────────────────────────────────────────────────────

    /** Public feed, newest published first. */
    @Transactional(readOnly = true)
    public List<BlogPostSummary> feed(User viewerOrNull) {
        var page = posts.findAllByPublishedAtIsNotNullOrderByPublishedAtDesc(
                PageRequest.of(0, FEED_LIMIT));
        return summarize(page, viewerOrNull);
    }

    /** An author's published posts — shown on their public profile. */
    @Transactional(readOnly = true)
    public List<BlogPostSummary> byAuthor(UUID authorId, User viewerOrNull) {
        return summarize(posts.findAllByAuthorIdAndPublishedAtIsNotNullOrderByPublishedAtDesc(authorId),
                viewerOrNull);
    }

    /** Everything the caller owns, drafts included. */
    @Transactional(readOnly = true)
    public List<BlogPostSummary> mine(User author) {
        return summarize(posts.findAllByAuthorIdOrderByCreatedAtDesc(author.getId()), author);
    }

    /**
     * Read one post by slug. Drafts resolve only for their author — everyone
     * else gets the same 404 a nonexistent slug gives, so an unpublished
     * title can't be probed for.
     */
    @Transactional(readOnly = true)
    public BlogPostDetail bySlug(String slug, User viewerOrNull) {
        BlogPost post = posts.findBySlug(slug).orElseThrow(BlogService::notFound);
        boolean mine = viewerOrNull != null && viewerOrNull.getId().equals(post.getAuthor().getId());
        if (!post.isPublished() && !mine) throw notFound();
        return detail(post, viewerOrNull, mine);
    }

    /** One of the caller's own posts by id, drafts included — the editor's load. */
    @Transactional(readOnly = true)
    public BlogPostDetail ownById(User caller, UUID id) {
        return detail(own(caller, id), caller, true);
    }

    // ─── writes ─────────────────────────────────────────────────────────

    /** Create a draft. Nothing is public until {@link #publish} runs. */
    @Transactional
    public BlogPostDetail create(User author, BlogPostRequest req) {
        BlogPost post = new BlogPost();
        post.setAuthor(author);
        post.setTitle(req.title().strip());
        post.setSummary(blankToNull(req.summary()));
        post.setBodyMd(req.bodyMd());
        post.setSlug(uniqueSlug(req.title()));
        post.setTags(normalizeTags(req.tags()));
        // No cover on create: it must be one of the post's own images, and
        // the post has no id (and so no images) yet.
        return detail(posts.save(post), author, true);
    }

    @Transactional
    public BlogPostDetail update(User caller, UUID id, BlogPostRequest req) {
        BlogPost post = own(caller, id);
        // Otherwise an agent could get one text approved and swap in another.
        if (caller.isBot() && post.isPublished()) throw needsReview();
        apply(post, req);
        return detail(posts.save(post), caller, true);
    }

    @Transactional
    public BlogPostDetail publish(User caller, UUID id, boolean publish) {
        BlogPost post = own(caller, id);
        if (publish && caller.isBot()) throw needsReview();
        return detail(setPublished(post, publish), caller, true);
    }

    private void apply(BlogPost post, BlogPostRequest req) {
        post.setTitle(req.title().strip());
        post.setSummary(blankToNull(req.summary()));
        post.setBodyMd(req.bodyMd());
        post.setCoverImageUrl(validCover(post.getId(), req.coverImageUrl()));
        post.setTags(normalizeTags(req.tags()));
        // Slug intentionally NOT recomputed here: it's settled once at first
        // publish (see setPublished) and frozen after, because moving it
        // breaks every shared link.
    }

    private BlogPost setPublished(BlogPost post, boolean publish) {
        if (publish && (post.getBodyMd() == null || post.getBodyMd().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "a post needs some body text before it can be published");
        }
        boolean firstPublish = false;
        if (publish && !post.isPublished()) {
            if (!post.isSlugFrozen()) {
                firstPublish = true;
                // First publish: the slug follows the FINAL title, not
                // whatever the title was when autosave created the draft.
                String base = slugify(post.getTitle());
                if (!base.equals(post.getSlug())) post.setSlug(uniqueSlug(post.getTitle()));
                post.setSlugFrozen(true);
            }
            post.setPublishedAt(Instant.now());
        } else if (!publish) {
            post.setPublishedAt(null);
        }
        BlogPost saved = posts.save(post);
        // Followers hear about a post once: unpublish/republish doesn't
        // re-notify (that would be a spam lever).
        if (firstPublish) notifications.notifyFollowersOfNewPost(post.getAuthor(), saved);
        return saved;
    }

    // ─── human review of bot posts ──────────────────────────────────────
    // No access check here: callers must have established that the person is
    // allowed to review. Every method 404s on a post by a human author.

    /** Every post by a bot account, drafts included, newest first. */
    @Transactional(readOnly = true)
    public List<BlogPostSummary> botPosts() {
        return summarize(posts.findAllByAuthorBotTrueOrderByCreatedAtDesc(), null);
    }

    @Transactional(readOnly = true)
    public BlogPostDetail botPost(UUID id) {
        return detail(byBot(id), null, false);
    }

    @Transactional
    public BlogPostDetail updateBotPost(UUID id, BlogPostRequest req) {
        BlogPost post = byBot(id);
        apply(post, req);
        return detail(posts.save(post), null, false);
    }

    /**
     * Publish exactly the text the reviewer read. The content comes with the
     * request, so a draft the bot changed in the meantime can't slip through.
     */
    @Transactional
    public BlogPostDetail approveBotPost(UUID id, BlogPostRequest reviewed) {
        BlogPost post = byBot(id);
        apply(post, reviewed);
        return detail(setPublished(post, true), null, false);
    }

    @Transactional
    public BlogPostDetail unpublishBotPost(UUID id) {
        return detail(setPublished(byBot(id), false), null, false);
    }

    @Transactional
    public void deleteBotPost(UUID id) {
        BlogPost post = byBot(id);
        posts.delete(post);
        images.deleteAll(post.getAuthor().getId(), post.getId());
    }

    private BlogPost byBot(UUID id) {
        return posts.findById(id).filter(p -> p.getAuthor().isBot()).orElseThrow(BlogService::notFound);
    }

    private static ResponseStatusException needsReview() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN,
                "bot accounts can only write drafts; a person has to approve what goes live");
    }

    @Transactional
    public void delete(User caller, UUID id) {
        BlogPost post = own(caller, id);
        posts.delete(post);
        images.deleteAll(post.getAuthor().getId(), post.getId());
    }

    /**
     * Toggle the caller's upvote. Returns the resulting count. Idempotent per
     * user by construction — the vote's key is (user, post).
     */
    @Transactional
    public long toggleUpvote(User voter, UUID postId) {
        BlogPost post = posts.findById(postId).orElseThrow(BlogService::notFound);
        if (!post.isPublished()) throw notFound();

        var id = new PostVote.Id(voter.getId(), postId);
        if (votes.existsById(id)) {
            votes.deleteById(id);
        } else {
            PostVote v = new PostVote();
            v.setId(id);
            v.setUser(voter);
            v.setPost(post);
            votes.save(v);
        }
        return votes.countByPostId(postId);
    }

    // ─── helpers ────────────────────────────────────────────────────────

    private BlogPost own(User caller, UUID id) {
        BlogPost post = posts.findById(id).orElseThrow(BlogService::notFound);
        if (!post.getAuthor().getId().equals(caller.getId())) {
            // 404 rather than 403 — same non-disclosure posture as projects.
            throw notFound();
        }
        return post;
    }

    /**
     * Batch the vote and comment counts so a 30-card feed costs three queries
     * instead of sixty-one.
     */
    private List<BlogPostSummary> summarize(List<BlogPost> page, User viewerOrNull) {
        if (page.isEmpty()) return List.of();
        List<UUID> ids = page.stream().map(BlogPost::getId).toList();

        Map<UUID, Long> voteCounts = new HashMap<>();
        for (var row : posts.countVotesFor(ids)) voteCounts.put(row.getPostId(), row.getVotes());
        Map<UUID, Long> commentCounts = new HashMap<>();
        for (var row : posts.countCommentsFor(ids)) commentCounts.put(row.getPostId(), row.getComments());

        UUID viewerId = viewerOrNull == null ? null : viewerOrNull.getId();
        var myVotes = viewerId == null ? List.<UUID>of() : votes.postIdsVotedBy(viewerId, ids);

        return page.stream().map(p -> new BlogPostSummary(
                p.getId(),
                p.getSlug(),
                p.getTitle(),
                summaryOrExcerpt(p),
                p.getAuthor().getId(),
                displayName(p.getAuthor()),
                CommunityService.md5Hex(p.getAuthor().getEmail()),
                p.getPublishedAt(),
                p.getUpdatedAt(),
                voteCounts.getOrDefault(p.getId(), 0L),
                commentCounts.getOrDefault(p.getId(), 0L),
                myVotes.contains(p.getId()),
                viewerId != null && viewerId.equals(p.getAuthor().getId()),
                !p.isPublished(),
                readingMinutes(p.getBodyMd()),
                p.getCoverImageUrl(),
                List.copyOf(p.getTags()),
                p.getAuthor().isBot()
        )).toList();
    }

    private BlogPostDetail detail(BlogPost p, User viewerOrNull, boolean mine) {
        UUID viewerId = viewerOrNull == null ? null : viewerOrNull.getId();
        User a = p.getAuthor();
        return new BlogPostDetail(
                p.getId(),
                p.getSlug(),
                p.getTitle(),
                p.getSummary(),
                p.getBodyMd(),
                a.getId(),
                displayName(a),
                CommunityService.md5Hex(a.getEmail()),
                a.getBio(),
                a.getWebsiteUrl(),
                a.getGithubUser(),
                a.getXUser(),
                a.getMastodonUrl(),
                a.getLinkedinUrl(),
                p.getCreatedAt(),
                p.getUpdatedAt(),
                p.getPublishedAt(),
                votes.countByPostId(p.getId()),
                viewerId != null && votes.existsById(new PostVote.Id(viewerId, p.getId())),
                mine,
                !p.isPublished(),
                readingMinutes(p.getBodyMd()),
                p.getCoverImageUrl(),
                List.copyOf(p.getTags()),
                a.isBot(),
                viewerId != null && !mine && follows.existsByFollowerIdAndFolloweeId(viewerId, a.getId())
        );
    }

    /**
     * URL-safe slug from the title, uniquified with a short suffix on
     * collision. Two people writing "Unpacking a Loader" both get a working
     * URL rather than the second one failing to save.
     */
    String uniqueSlug(String title) {
        String base = slugify(title);
        if (!posts.existsBySlug(base)) return base;
        for (int i = 2; i < 50; i++) {
            String candidate = base + "-" + i;
            if (!posts.existsBySlug(candidate)) return candidate;
        }
        return base + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    /** Visible for testing. */
    static String slugify(String title) {
        String s = title == null ? "" : title.toLowerCase(Locale.ROOT).strip();
        // Strip accents so "Análisis" becomes "analisis" rather than vanishing.
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        s = s.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (s.length() > 80) {
            s = s.substring(0, 80).replaceAll("-+$", "");
        }
        // A title of pure punctuation or non-Latin script leaves nothing
        // usable; fall back to something that still routes.
        return s.isBlank() ? "post-" + UUID.randomUUID().toString().substring(0, 8) : s;
    }

    /** Visible for testing. */
    static int readingMinutes(String body) {
        if (body == null || body.isBlank()) return 1;
        int words = body.trim().split("\\s+").length;
        return Math.max(1, (int) Math.ceil(words / (double) WPM));
    }

    private static String summaryOrExcerpt(BlogPost p) {
        if (p.getSummary() != null && !p.getSummary().isBlank()) return p.getSummary();
        return excerpt(p.getBodyMd());
    }

    /** Visible for testing. First readable prose, stripped of markdown noise. */
    static String excerpt(String body) {
        if (body == null) return "";
        String text = body
                .replaceAll("(?s)```.*?```", " ")     // fenced code
                .replaceAll("!\\[[^\\]]*\\]\\([^)]*\\)", " ")   // images
                .replaceAll("\\[([^\\]]*)\\]\\([^)]*\\)", "$1") // links -> text
                .replaceAll("[#>*_`~]", " ")
                .replaceAll("\\s+", " ")
                .strip();
        return text.length() <= 200 ? text : text.substring(0, 200).stripTrailing() + "…";
    }

    private static String displayName(User u) {
        if (u.getDisplayName() != null && !u.getDisplayName().isBlank()) return u.getDisplayName();
        String email = u.getEmail();
        if (email != null && email.contains("@")) return email.substring(0, email.indexOf('@'));
        return "anonymous researcher";
    }

    /**
     * Visible for testing. A cover must be one of this post's own images, so
     * the hero/og:image can never be pointed at an arbitrary URL.
     */
    static String validCover(UUID postId, String url) {
        if (url == null || url.isBlank()) return null;
        String prefix = BlogImageService.publicPath(postId, "");
        String name = url.startsWith(prefix) ? url.substring(prefix.length()) : "";
        if (!name.matches("^[0-9a-f-]{36}\\.(png|jpg|gif|webp)$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "cover must be an image uploaded to this post");
        }
        return url;
    }

    /** Visible for testing. "#Malware Analysis" -> "malware-analysis"; null if nothing usable. */
    static String normalizeTag(String raw) {
        if (raw == null) return null;
        String t = raw.toLowerCase(Locale.ROOT).strip().replaceFirst("^#+", "");
        t = java.text.Normalizer.normalize(t, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        t = t.replaceAll("[\\s_]+", "-").replaceAll("[^a-z0-9+.#-]", "").replaceAll("-{2,}", "-")
                .replaceAll("^[-.]+|[-.]+$", "");
        if (t.length() > 30) t = t.substring(0, 30).replaceAll("[-.]+$", "");
        return t.isEmpty() ? null : t;
    }

    /** Visible for testing. Normalized, deduped, order kept, capped at {@link #MAX_TAGS}. */
    static List<String> normalizeTags(List<String> raw) {
        if (raw == null) return new ArrayList<>();
        var out = new LinkedHashSet<String>();
        for (String r : raw) {
            String t = normalizeTag(r);
            if (t != null) out.add(t);
            if (out.size() == MAX_TAGS) break;
        }
        return new ArrayList<>(out);
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.strip();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "post not found");
    }
}
