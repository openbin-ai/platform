package ai.openapk.core.blog.dto;

import java.util.List;

/** One page of the blog feed. {@code hasMore} saves the client a count query. */
public record BlogFeedPage(List<BlogPostSummary> items, int page, boolean hasMore) {}
