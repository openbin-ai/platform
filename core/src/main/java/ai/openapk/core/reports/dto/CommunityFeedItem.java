package ai.openapk.core.reports.dto;

import ai.openapk.core.blog.dto.BlogPostSummary;

import java.time.Instant;

/**
 * One card in the mixed community feed: exactly one of {@code report} /
 * {@code post} is set, named by {@code type} ("report" | "post").
 */
public record CommunityFeedItem(
        String type,
        CommunityReportSummary report,
        BlogPostSummary post,
        Instant at,
        long votes
) {
    public static CommunityFeedItem of(CommunityReportSummary r) {
        return new CommunityFeedItem("report", r, null, r.communityPublishedAt(), r.voteCount());
    }

    public static CommunityFeedItem of(BlogPostSummary p) {
        return new CommunityFeedItem("post", null, p, p.publishedAt(), p.upvotes());
    }
}
