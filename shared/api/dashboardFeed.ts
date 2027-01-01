import { useEffect, useState } from 'react'
import { blogFeedPagePath, type BlogFeedPage } from './blog'
import { useApi } from './client'
import { mixedFeedPath, type CommunityFeedItem, type CommunityReportSummary } from './community'
import { mergeFeed } from './mergeFeed'
import { personalFeedPath } from './social'

export type DashboardTab = 'latest' | 'foryou'

const SIZE = 6

/**
 * The dashboard's community cards: reports and blog posts together, newest
 * first. "For you" is the same mix limited to people the viewer follows.
 */
export function useDashboardFeed(kind: 'bin' | 'apk', tab: DashboardTab) {
  const api = useApi()
  const [items, setItems] = useState<CommunityFeedItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setItems(null)
    setError(null)
    const load =
      tab === 'latest'
        ? api<CommunityFeedItem[]>(mixedFeedPath(kind, { size: SIZE }))
        : Promise.all([
            api<CommunityReportSummary[]>(personalFeedPath(kind, 0, SIZE)),
            api<BlogFeedPage>(blogFeedPagePath({ sort: 'following', size: SIZE })),
          ]).then(([reports, posts]) => mergeFeed(reports, posts.items, SIZE))
    load
      .then((rows) => { if (!cancelled) setItems(rows) })
      .catch((e: Error) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [api, kind, tab])

  return { items, error }
}
