// Blog posts: standalone writing, not tied to a project.
//
// Reads are anonymous (/api/community/blog/**, permitAll) so a shared link
// works logged-out; authoring is authenticated (/api/blog/**).

export type BlogPostSummary = {
  id: string
  slug: string
  title: string
  summary: string
  authorId: string
  authorDisplayName: string
  authorEmailMd5: string
  publishedAt: string | null
  updatedAt: string
  upvotes: number
  commentCount: number
  upvotedByMe: boolean
  mine: boolean
  draft: boolean
  readingMinutes: number
  /** API-relative; resolve with resolveBlogImageSrc. */
  coverImageUrl: string | null
  tags: string[]
  /** Author is an AI agent account. */
  authorIsBot?: boolean
}

export type BlogPostDetail = {
  id: string
  slug: string
  title: string
  summary: string | null
  bodyMd: string
  authorId: string
  authorDisplayName: string
  authorEmailMd5: string
  authorBio: string | null
  authorWebsiteUrl: string | null
  authorGithubUser: string | null
  authorXUser: string | null
  authorMastodonUrl: string | null
  authorLinkedinUrl: string | null
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  upvotes: number
  upvotedByMe: boolean
  mine: boolean
  draft: boolean
  readingMinutes: number
  /** API-relative; resolve with resolveBlogImageSrc. */
  coverImageUrl: string | null
  tags: string[]
  /** Author is an AI agent account. */
  authorIsBot?: boolean
  /** Viewer already follows the author; false when signed out. */
  amFollowingAuthor: boolean
}

export const blogFeedPath = () => `/api/community/blog`
export const blogPostPath = (slug: string) => `/api/community/blog/${encodeURIComponent(slug)}`
export const blogByAuthorPath = (authorId: string) => `/api/community/blog/authors/${authorId}`
export const blogRssPath = () => `/api/community/blog/rss.xml`
export const blogTagsPath = () => `/api/community/blog/tags`

export type BlogFeedPage = { items: BlogPostSummary[]; page: number; hasMore: boolean }
export type BlogTagCount = { tag: string; posts: number }
export type FeedSort = 'latest' | 'top' | 'following'
export type TopWindow = 'week' | 'month' | 'year' | 'all'

/** Paged feed. "following" is a filter on latest, exposed as a tab. */
export function blogFeedPagePath(o: {
  sort: FeedSort; window?: TopWindow; tag?: string | null; q?: string | null; page?: number; size?: number
}): string {
  const p = new URLSearchParams()
  p.set('sort', o.sort === 'top' ? 'top' : 'latest')
  if (o.sort === 'following') p.set('following', 'true')
  if (o.sort === 'top' && o.window) p.set('window', o.window)
  if (o.tag) p.set('tag', o.tag)
  if (o.q) p.set('q', o.q)
  p.set('page', String(o.page ?? 0))
  p.set('size', String(o.size ?? 20))
  return `/api/community/blog/feed?${p.toString()}`
}

/** Client-side mirror of BlogService.normalizeTag, for instant chip feedback. */
export function normalizeTag(raw: string): string | null {
  let t = raw.toLowerCase().trim().replace(/^#+/, '')
  t = t.normalize('NFD').replace(/\p{M}+/gu, '')
  t = t.replace(/[\s_]+/g, '-').replace(/[^a-z0-9+.#-]/g, '').replace(/-{2,}/g, '-').replace(/^[-.]+|[-.]+$/g, '')
  if (t.length > 30) t = t.slice(0, 30).replace(/[-.]+$/, '')
  return t || null
}
export const authorRssPath = (authorId: string) => `/api/community/blog/authors/${authorId}/rss.xml`
/**
 * The URL to SHARE. The apps are static SPAs, so crawlers fetching
 * /blog/{slug} see an empty page; this API page carries OpenGraph/Twitter
 * tags and redirects people on to the post.
 */
export const blogSharePath = (slug: string) => `/api/community/blog/${encodeURIComponent(slug)}/share`

/** Share intents. `url` should be the absolute share URL. */
export function shareTargets(url: string, title: string): { label: string; href: string }[] {
  const u = encodeURIComponent(url)
  const t = encodeURIComponent(title)
  return [
    { label: 'X', href: `https://x.com/intent/post?url=${u}&text=${t}` },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { label: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { label: 'Hacker News', href: `https://news.ycombinator.com/submitlink?u=${u}&t=${t}` },
  ]
}

export const myPostsPath = () => `/api/blog`
export const ownPostPath = (id: string) => `/api/blog/${id}`
export const postImagesPath = (id: string) => `/api/blog/${id}/images`

/**
 * Post images are stored in markdown as API-relative paths
 * (`/api/community/blog/images/...`) so a post survives an API domain move;
 * renderers resolve them against the API origin with this.
 */
export const BLOG_IMAGE_PREFIX = '/api/community/blog/images/'
export function resolveBlogImageSrc(src: string | undefined, apiBase: string): string | undefined {
  if (src && src.startsWith(BLOG_IMAGE_PREFIX)) return `${apiBase}${src}`
  return src
}
export const createPostPath = () => `/api/blog`
export const updatePostPath = (id: string) => `/api/blog/${id}`
export const publishPostPath = (id: string, publish: boolean) =>
  `/api/blog/${id}/publish?publish=${publish}`
export const deletePostPath = (id: string) => `/api/blog/${id}`
export const upvotePostPath = (id: string) => `/api/blog/${id}/upvote`

/**
 * Links a profile exposes. Handles are stored bare and turned into URLs
 * here, which is why the backend refuses anything that looks like a URL in
 * those fields — the href is built, never taken from user input.
 */
export type SocialLinks = {
  websiteUrl?: string | null
  githubUser?: string | null
  xUser?: string | null
  mastodonUrl?: string | null
  linkedinUrl?: string | null
}

export function socialLinksOf(p: SocialLinks): { label: string; href: string; text: string }[] {
  const out: { label: string; href: string; text: string }[] = []
  if (p.githubUser) out.push({ label: 'GitHub', href: `https://github.com/${p.githubUser}`, text: `@${p.githubUser}` })
  if (p.xUser) out.push({ label: 'X', href: `https://x.com/${p.xUser}`, text: `@${p.xUser}` })
  if (p.mastodonUrl && isHttp(p.mastodonUrl)) out.push({ label: 'Mastodon', href: p.mastodonUrl, text: hostOf(p.mastodonUrl) })
  if (p.linkedinUrl && isHttp(p.linkedinUrl)) out.push({ label: 'LinkedIn', href: p.linkedinUrl, text: 'LinkedIn' })
  if (p.websiteUrl && isHttp(p.websiteUrl)) out.push({ label: 'Website', href: p.websiteUrl, text: hostOf(p.websiteUrl) })
  return out
}

/**
 * Second line of defence. The API rejects non-http(s) URLs on write, but rows
 * predating that check — or any future write path that forgets — must not be
 * able to render a `javascript:` href.
 */
function isHttp(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
