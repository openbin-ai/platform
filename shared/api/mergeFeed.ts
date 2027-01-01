import type { BlogPostSummary } from './blog'
import type { CommunityFeedItem, CommunityReportSummary } from './community'

/** Reports and posts as one list, newest first, capped at `limit`. */
export function mergeFeed(
  reports: CommunityReportSummary[],
  posts: BlogPostSummary[],
  limit: number,
): CommunityFeedItem[] {
  const items: CommunityFeedItem[] = [
    ...reports.map((r) => ({ type: 'report' as const, report: r, post: null, at: r.communityPublishedAt, votes: r.voteCount })),
    ...posts.map((p) => ({ type: 'post' as const, report: null, post: p, at: p.publishedAt ?? p.updatedAt, votes: p.upvotes })),
  ]
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit)
}
