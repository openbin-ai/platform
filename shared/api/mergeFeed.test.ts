import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BlogPostSummary } from './blog.ts'
import type { CommunityReportSummary } from './community.ts'
import { mergeFeed } from './mergeFeed.ts'

const report = (title: string, at: string) => ({ title, communityPublishedAt: at, voteCount: 0 }) as CommunityReportSummary
const post = (title: string, at: string) => ({ title, publishedAt: at, updatedAt: at, upvotes: 0 }) as BlogPostSummary

test('reports and posts interleave by date and respect the limit', () => {
  const got = mergeFeed(
    [report('r-new', '2026-12-28T10:00:00Z'), report('r-old', '2026-12-01T10:00:00Z')],
    [post('p-newest', '2026-12-28T11:00:00Z'), post('p-mid', '2026-12-20T10:00:00.123456Z')],
    3,
  )
  assert.deepEqual(got.map((i) => (i.report ?? i.post)!.title), ['p-newest', 'r-new', 'p-mid'])
})
