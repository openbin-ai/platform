package ai.openapk.core.reports;

import ai.openapk.core.auth.User;
import ai.openapk.core.blog.BlogService;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.reports.dto.CommunityFeedItem;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.IntFunction;

/**
 * The community feed with published reports AND blog posts in one stream.
 *
 * <p>Each source is already sorted (newest, or most upvoted for trending),
 * so mixed page p is a merge of the top (p+1)*size of each, sliced. Sources
 * are read in their own capped pages until there's enough. Deep pages cost
 * more, so the page number is capped; the feed is a browse surface, and
 * search/filters exist for digging.
 *
 * <p>Report-only filters (malware type, SHA-256, several tags) drop posts:
 * a post has no malware type or binary, and blog tag filtering takes one tag.
 */
@Service
public class CommunityMixedFeedService {

    static final int MAX_PAGE = 25;
    private static final int SOURCE_PAGE = 50;

    private final CommunityService reports;
    private final BlogService blog;

    public CommunityMixedFeedService(CommunityService reports, BlogService blog) {
        this.reports = reports;
        this.blog = blog;
    }

    public List<CommunityFeedItem> feed(ProjectKind kind, String type, String q, String malwareType,
                                        List<String> tags, String sha256, String sort,
                                        int page, int size, User viewerOrNull) {
        int limit = Math.max(1, Math.min(size, SOURCE_PAGE));
        int p = Math.max(0, Math.min(page, MAX_PAGE));
        int need = (p + 1) * limit;
        boolean trending = "trending".equalsIgnoreCase(sort);
        List<String> tagList = tags == null ? List.of() : tags.stream().filter(t -> t != null && !t.isBlank()).toList();

        boolean wantReports = !"posts".equalsIgnoreCase(type);
        boolean wantPosts = !"reports".equalsIgnoreCase(type)
                && isBlank(malwareType) && isBlank(sha256) && tagList.size() <= 1;

        List<CommunityFeedItem> all = new ArrayList<>();
        if (wantReports) {
            all.addAll(top(need, pg -> reports.feed(kind, q, malwareType, tagList, sha256, sort, pg, SOURCE_PAGE)
                    .stream().map(CommunityFeedItem::of).toList()));
        }
        if (wantPosts) {
            String tag = tagList.isEmpty() ? null : tagList.get(0);
            all.addAll(top(need, pg -> blog.feedPage(new BlogService.FeedQuery(
                            trending ? "top" : "latest", "all", tag, q, false, pg, SOURCE_PAGE), viewerOrNull)
                    .items().stream().map(CommunityFeedItem::of).toList()));
        }

        all.sort(order(trending));
        int from = Math.min(p * limit, all.size());
        int to = Math.min(from + limit, all.size());
        return List.copyOf(all.subList(from, to));
    }

    /** Visible for testing: newest first, or votes then newest when trending. */
    static Comparator<CommunityFeedItem> order(boolean trending) {
        Comparator<CommunityFeedItem> newest = Comparator.comparing(CommunityFeedItem::at,
                Comparator.nullsLast(Comparator.reverseOrder()));
        return trending
                ? Comparator.comparingLong(CommunityFeedItem::votes).reversed().thenComparing(newest)
                : newest;
    }

    /** Read a sorted source page by page until it yields {@code need} items or runs dry. */
    static List<CommunityFeedItem> top(int need, IntFunction<List<CommunityFeedItem>> pageFn) {
        List<CommunityFeedItem> out = new ArrayList<>();
        for (int pg = 0; out.size() < need; pg++) {
            List<CommunityFeedItem> batch = pageFn.apply(pg);
            out.addAll(batch);
            if (batch.size() < SOURCE_PAGE) break;
        }
        return out.size() > need ? out.subList(0, need) : out;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
