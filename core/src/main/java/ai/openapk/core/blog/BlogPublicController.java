package ai.openapk.core.blog;

import ai.openapk.core.auth.CurrentUserService;
import ai.openapk.core.blog.dto.BlogFeedPage;
import ai.openapk.core.blog.dto.BlogPostDetail;
import ai.openapk.core.blog.dto.BlogTagCount;
import ai.openapk.core.blog.dto.BlogPostSummary;
import ai.openapk.core.social.CommentsService;
import ai.openapk.core.social.dto.CommentResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.UUID;

/**
 * Anonymous reads for blog posts. Mounted under /api/community/** which
 * SecurityConfig permits without auth, so a shared post link works for a
 * logged-out visitor — the same posture the community report pages have.
 *
 * <p>Reads are personalized when a token happens to be present
 * ({@code currentOrNull}), which is what drives "you already upvoted this"
 * without forcing a sign-in wall on the reader.
 */
@RestController
@RequestMapping("/api/community/blog")
public class BlogPublicController {

    private final BlogService service;
    private final CommentsService comments;
    private final CurrentUserService currentUser;
    private final BlogImageService images;
    private final BlogShareService share;

    public BlogPublicController(BlogService service, CommentsService comments,
                                CurrentUserService currentUser, BlogImageService images,
                                BlogShareService share) {
        this.service = service;
        this.comments = comments;
        this.currentUser = currentUser;
        this.images = images;
        this.share = share;
    }

    private static final MediaType RSS = MediaType.parseMediaType("application/rss+xml;charset=UTF-8");

    /** Site-wide RSS. Literal path wins over /{slug}; slugs never contain a dot. */
    @GetMapping("/rss.xml")
    public ResponseEntity<String> rss() {
        return ResponseEntity.ok().contentType(RSS)
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=600")
                .body(share.rss(null));
    }

    @GetMapping("/authors/{authorId}/rss.xml")
    public ResponseEntity<String> authorRss(@PathVariable UUID authorId) {
        return ResponseEntity.ok().contentType(RSS)
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=600")
                .body(share.rss(authorId));
    }

    /**
     * Link-preview page for crawlers (OpenGraph/Twitter tags), redirecting
     * humans to the app. Preview bots fetching {@code /blog/<slug>} on either
     * app are routed here by a CloudFront function (infra/cloudfront-blog-og.js),
     * which uses {@code /share/apk} on openapk.ai (a path, not a query
     * parameter, because the SPA behaviours may not forward query strings).
     */
    @GetMapping({"/{slug}/share", "/{slug}/share/{app}"})
    public ResponseEntity<String> sharePage(@PathVariable String slug,
                                            @PathVariable(name = "app", required = false) String app) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/html;charset=UTF-8"))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=300")
                .body(share.shareHtml(slug, "apk".equals(app)));
    }

    /**
     * Post images. Anonymous by design (an {@code <img>} carries no token) —
     * the random filename is the capability; see {@link BlogImageService}.
     * A 302 is fine here, unlike authed media: the browser loads it as a
     * plain image request with no Authorization header to trip CORS.
     */
    @GetMapping("/images/{postId}/{filename}")
    public ResponseEntity<?> image(@PathVariable UUID postId, @PathVariable String filename) {
        var resolved = images.resolve(postId, filename);
        if (resolved instanceof BlogImageService.Resolved.Presigned p) {
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(p.url())
                    .header(HttpHeaders.CACHE_CONTROL, "public, max-age=300")
                    .build();
        }
        var local = (BlogImageService.Resolved.Local) resolved;
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(local.contentType()))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400, immutable")
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(local.path()));
    }

    /**
     * Paged, filterable feed. {@code following=true} needs a signed-in
     * viewer and is empty otherwise. See {@link BlogService#feedPage}.
     */
    @GetMapping("/feed")
    public BlogFeedPage feedPage(@RequestParam(defaultValue = "latest") String sort,
                                 @RequestParam(defaultValue = "week") String window,
                                 @RequestParam(required = false) String tag,
                                 @RequestParam(required = false) String q,
                                 @RequestParam(defaultValue = "false") boolean following,
                                 @RequestParam(defaultValue = "0") int page,
                                 @RequestParam(defaultValue = "20") int size) {
        return service.feedPage(new BlogService.FeedQuery(sort, window, tag, q, following, page, size),
                currentUser.currentOrNull());
    }

    @GetMapping("/tags")
    public List<BlogTagCount> tags(@RequestParam(defaultValue = "30") int limit) {
        return service.topTags(limit);
    }

    /** Legacy unpaged feed (latest 30). Kept for clients built before /feed. */
    @GetMapping
    public List<BlogPostSummary> feed() {
        return service.feed(currentUser.currentOrNull());
    }

    @GetMapping("/authors/{authorId}")
    public List<BlogPostSummary> byAuthor(@PathVariable UUID authorId) {
        return service.byAuthor(authorId, currentUser.currentOrNull());
    }

    @GetMapping("/{slug}")
    public BlogPostDetail post(@PathVariable String slug) {
        return service.bySlug(slug, currentUser.currentOrNull());
    }

    @GetMapping("/{slug}/comments")
    public List<CommentResponse> comments(@PathVariable String slug,
                                          @RequestParam(defaultValue = "hot") String sort) {
        // Resolve the slug first so the thread 404s exactly like the post does
        // (drafts included) rather than returning an empty list.
        BlogPostDetail post = service.bySlug(slug, currentUser.currentOrNull());
        return comments.listForPost(post.id(), currentUser.currentOrNull(), sort);
    }
}
