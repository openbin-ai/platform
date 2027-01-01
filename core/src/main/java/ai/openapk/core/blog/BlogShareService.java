package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.config.OpenApkProperties;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

/**
 * What crawlers and feed readers see. Both web apps are static SPAs, so a
 * link-preview bot (X, LinkedIn, Slack, Discord) fetching /blog/{slug} gets an
 * empty index.html. This renders the same post as a tiny HTML page carrying
 * OpenGraph/Twitter tags that redirects humans on to the app, plus RSS.
 *
 * <p>Everything interpolated is escaped: titles and summaries are author
 * text, and this is the one place the backend emits HTML.
 */
@Service
public class BlogShareService {

    private static final int RSS_LIMIT = 30;

    private final BlogPostRepository posts;
    private final OpenApkProperties props;

    public BlogShareService(BlogPostRepository posts, OpenApkProperties props) {
        this.posts = posts;
        this.props = props;
    }

    /** Canonical, human-facing URL of a post in the web app. */
    public String postUrl(String slug) {
        return appBase() + "/blog/" + slug;
    }

    /**
     * Brand card used when a post has no cover. Hosted on the landing site
     * (1200x630). Without any og:image, X shows no card at all and Discord a
     * bare text embed, which is what made shared posts look like plain links.
     */
    static final String FALLBACK_IMAGE = "https://openbin.ai/og-image.png";

    /**
     * Link-preview page for one post. {@code apk} says which app the link was
     * shared from, so og:url, the refresh target and the site name point back
     * at that app (the blog is shared, the domains are not). The canonical is
     * always OpenBin's copy, so search engines see one post instead of two.
     */
    @Transactional(readOnly = true)
    public String shareHtml(String slug, boolean apk) {
        BlogPost p = posts.findBySlug(slug)
                .filter(BlogPost::isPublished)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "post not found"));
        User a = p.getAuthor();
        return render(new Card(p.getTitle(), description(p), p.getSlug(), p.getPublishedAt().toString(),
                displayName(a), a.getXUser(), p.getCoverImageUrl()), apk);
    }

    /** What a preview needs from a post; split out so rendering is testable without the database. */
    record Card(String title, String description, String slug, String publishedAt,
                String author, String xUser, String coverPath) {}

    String render(Card c, boolean apk) {
        String site = apk ? "OpenAPK" : "OpenBin";
        String url = (apk ? apkBase() : appBase()) + "/blog/" + c.slug();
        boolean cover = c.coverPath() != null && !c.coverPath().isBlank();
        String image = cover ? apiBase() + c.coverPath() : FALLBACK_IMAGE;

        StringBuilder h = new StringBuilder(1536);
        h.append("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">");
        h.append("<title>").append(esc(c.title())).append(" — ").append(site).append("</title>");
        meta(h, "name", "description", c.description());
        h.append("<link rel=\"canonical\" href=\"").append(esc(postUrl(c.slug()))).append("\">");
        meta(h, "property", "og:type", "article");
        meta(h, "property", "og:site_name", site);
        meta(h, "property", "og:title", c.title());
        meta(h, "property", "og:description", c.description());
        meta(h, "property", "og:url", url);
        meta(h, "property", "og:image", image);
        meta(h, "property", "og:image:alt", cover ? c.title() : site + " research blog");
        if (!cover) {
            meta(h, "property", "og:image:width", "1200");
            meta(h, "property", "og:image:height", "630");
        }
        meta(h, "property", "article:published_time", c.publishedAt());
        meta(h, "property", "article:author", c.author());
        meta(h, "name", "author", c.author());
        meta(h, "name", "twitter:card", "summary_large_image");
        meta(h, "name", "twitter:title", c.title());
        meta(h, "name", "twitter:description", c.description());
        meta(h, "name", "twitter:image", image);
        if (c.xUser() != null && c.xUser().matches("^[A-Za-z0-9_]{1,15}$")) {
            meta(h, "name", "twitter:creator", "@" + c.xUser());
        }
        // Humans only land here from an old API share link; send them on.
        h.append("<meta http-equiv=\"refresh\" content=\"0;url=").append(esc(url)).append("\">");
        h.append("</head><body><p><a href=\"").append(esc(url)).append("\">")
                .append(esc(c.title())).append("</a> by ").append(esc(c.author())).append("</p></body></html>");
        return h.toString();
    }

    /** Site-wide feed, or one author's when {@code authorId} is non-null. */
    @Transactional(readOnly = true)
    public String rss(UUID authorId) {
        List<BlogPost> items = authorId == null
                ? posts.findAllByPublishedAtIsNotNullOrderByPublishedAtDesc(PageRequest.of(0, RSS_LIMIT))
                : posts.findAllByAuthorIdAndPublishedAtIsNotNullOrderByPublishedAtDesc(authorId)
                        .stream().limit(RSS_LIMIT).toList();
        String channelTitle = "OpenBin research blog";
        String channelLink = appBase() + "/blog";
        String self = apiBase() + "/api/community/blog/rss.xml";
        if (authorId != null) {
            String name = items.isEmpty() ? "researcher" : displayName(items.get(0).getAuthor());
            channelTitle = name + " on OpenBin";
            channelLink = appBase() + "/u/" + authorId;
            self = apiBase() + "/api/community/blog/authors/" + authorId + "/rss.xml";
        }

        StringBuilder x = new StringBuilder(4096);
        x.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        x.append("<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\"><channel>");
        x.append("<title>").append(esc(channelTitle)).append("</title>");
        x.append("<link>").append(esc(channelLink)).append("</link>");
        x.append("<description>Reverse-engineering write-ups from the OpenBin community</description>");
        x.append("<atom:link href=\"").append(esc(self)).append("\" rel=\"self\" type=\"application/rss+xml\"/>");
        for (BlogPost p : items) {
            String url = postUrl(p.getSlug());
            x.append("<item>");
            x.append("<title>").append(esc(p.getTitle())).append("</title>");
            x.append("<link>").append(esc(url)).append("</link>");
            x.append("<guid isPermaLink=\"true\">").append(esc(url)).append("</guid>");
            x.append("<pubDate>").append(DateTimeFormatter.RFC_1123_DATE_TIME
                    .format(p.getPublishedAt().atOffset(ZoneOffset.UTC))).append("</pubDate>");
            x.append("<dc:creator>").append(esc(displayName(p.getAuthor()))).append("</dc:creator>");
            x.append("<description>").append(esc(description(p))).append("</description>");
            x.append("</item>");
        }
        x.append("</channel></rss>");
        return x.toString();
    }

    private static String description(BlogPost p) {
        if (p.getSummary() != null && !p.getSummary().isBlank()) return p.getSummary();
        return BlogService.excerpt(p.getBodyMd());
    }

    private static void meta(StringBuilder h, String attr, String key, String value) {
        h.append("<meta ").append(attr).append("=\"").append(key).append("\" content=\"")
                .append(esc(value)).append("\">");
    }

    /** Visible for testing. Safe for HTML text, attribute values and XML. */
    static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&' -> b.append("&amp;");
                case '<' -> b.append("&lt;");
                case '>' -> b.append("&gt;");
                case '"' -> b.append("&quot;");
                case '\'' -> b.append("&#39;");
                default -> {
                    // XML 1.0 forbids most control characters outright.
                    if (c >= 0x20 || c == '\n' || c == '\r' || c == '\t') b.append(c);
                }
            }
        }
        return b.toString();
    }

    public String appBase() {
        String u = props.web() == null ? null : props.web().openbinUrl();
        return trim(u == null || u.isBlank() ? "https://app.openbin.ai" : u);
    }

    public String apkBase() {
        String u = props.web() == null ? null : props.web().openapkUrl();
        return trim(u == null || u.isBlank() ? "https://openapk.ai" : u);
    }

    private String apiBase() {
        String u = props.web() == null ? null : props.web().apiUrl();
        return trim(u == null || u.isBlank() ? "https://api.openapk.ai" : u);
    }

    private static String trim(String u) {
        return u.replaceAll("/+$", "");
    }

    private static String displayName(User u) {
        if (u.getDisplayName() != null && !u.getDisplayName().isBlank()) return u.getDisplayName();
        String email = u.getEmail();
        if (email != null && email.contains("@")) return email.substring(0, email.indexOf('@'));
        return "anonymous researcher";
    }
}
