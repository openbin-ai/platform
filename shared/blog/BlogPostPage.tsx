import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { API_BASE, ApiError, useApi } from '@shared/api/client'
import { siteOrigin } from '../seo/dom'
import { ownedCanonical } from '../seo/sites'
import { usePageMeta } from '../seo/usePageMeta'
import { extractToc, type TocEntry } from '@shared/api/headings'
import { BotBadge } from '@shared/components/BotBadge'
import { Gravatar } from '@shared/components/Gravatar'
import { useBlogHost } from './BlogContext'
import { CommentsThread } from '@shared/components/CommentsThread'
import { FollowButton } from '@shared/components/FollowButton'
import {
  authorRssPath,
  blogPostPath,
  resolveBlogImageSrc,
  shareTargets,
  socialLinksOf,
  upvotePostPath,
  type BlogPostDetail,
} from '@shared/api/blog'

/** A single post: body, author byline with their links, upvote, discussion. */
export function BlogPostPage() {
  const { Markdown, appName, router } = useBlogHost()
  const { Link } = router
  const { slug = '' } = router.useParams()
  const api = useApi()
  const auth = useAuth()
  const [post, setPost] = useState<BlogPostDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const [voting, setVoting] = useState(false)
  const toc = useMemo(() => (post ? extractToc(post.bodyMd) : []), [post])

  // Link-preview bots don't run this; they are routed to the API's /share page
  // by infra/cloudfront-blog-og.js.
  usePageMeta(
    missing
      ? { title: `Post not found | ${appName}`, noindex: true }
      : post && {
          title: `${post.title} — ${appName}`,
          description: post.summary || undefined,
          // Both apps show every post; OpenBin's is the main copy.
          canonical: ownedCanonical('openbin', `/blog/${post.slug}`, siteOrigin()),
        },
  )

  // A deep link (#section) can't scroll until the async body has rendered.
  useEffect(() => {
    if (!post || !window.location.hash) return
    const id = decodeURIComponent(window.location.hash.slice(1))
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
  }, [post])

  useEffect(() => {
    setPost(null)
    setError(null)
    setMissing(false)
    // On a hard refresh this runs signed out, then again once the session loads;
    // a late signed-out reply must not overwrite the personalized one.
    let stale = false
    void (async () => {
      try {
        const loaded = await api<BlogPostDetail>(blogPostPath(slug))
        if (!stale) setPost(loaded)
      } catch (e) {
        if (stale) return
        setError(e instanceof Error ? e.message : 'Post not found')
        setMissing(e instanceof ApiError && e.status === 404)
      }
    })()
    return () => { stale = true }
  }, [api, slug])

  const toggleUpvote = useCallback(async () => {
    if (!auth.isAuthenticated) { void auth.signinRedirect(); return }
    if (!post) return
    setVoting(true)
    try {
      const r = await api<{ upvotes: number }>(upvotePostPath(post.id), { method: 'POST' })
      setPost({ ...post, upvotes: r.upvotes, upvotedByMe: !post.upvotedByMe })
    } catch {
      // Leave the count as-is; a failed toggle shouldn't lie about state.
    } finally {
      setVoting(false)
    }
  }, [api, auth, post])

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">{error}</p>
        <Link to="/blog" className="mt-3 inline-block text-sm text-purple-400 hover:underline">
          ← All posts
        </Link>
      </div>
    )
  }
  if (!post) return <p className="mx-auto max-w-3xl px-4 py-8 text-sm text-zinc-500">Loading…</p>

  // The detail payload prefixes the author's links; socialLinksOf takes the
  // profile shape, so map rather than duplicating the link-building rules.
  const links = socialLinksOf({
    websiteUrl: post.authorWebsiteUrl,
    githubUser: post.authorGithubUser,
    xUser: post.authorXUser,
    mastodonUrl: post.authorMastodonUrl,
    linkedinUrl: post.authorLinkedinUrl,
  })

  const showToc = toc.length >= 3
  return (
    <div className="mx-auto flex max-w-6xl justify-center gap-10 px-4">
    <article className="w-full min-w-0 max-w-3xl py-8">
      <Link to="/blog" className="text-xs text-zinc-500 hover:text-zinc-300">← All posts</Link>

      {post.draft && (
        <p className="mt-3 rounded border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-300">
          This is a draft — only you can see it.
        </p>
      )}

      {post.coverImageUrl && (
        <img src={resolveBlogImageSrc(post.coverImageUrl, API_BASE)} alt=""
          className="mt-4 max-h-[420px] w-full rounded border border-zinc-800 object-cover" />
      )}

      <h1 className="mt-4 text-3xl font-semibold leading-tight text-zinc-100">{post.title}</h1>
      {post.summary && <p className="mt-2 text-base text-zinc-400">{post.summary}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-500">
        <Link to={`/u/${post.authorId}`} className="flex items-center gap-2 hover:text-zinc-300">
          <Gravatar emailMd5={post.authorEmailMd5} size={24} />
          <span className="text-sm text-zinc-300">{post.authorDisplayName}</span>
        </Link>
        {post.authorIsBot && <BotBadge />}
        {!post.mine && <FollowButton userId={post.authorId} initialFollowing={post.amFollowingAuthor} />}
        {post.publishedAt && <span>{new Date(post.publishedAt).toLocaleDateString()}</span>}
        <span>{post.readingMinutes} min read</span>
        {post.tags.map((t) => (
          <Link key={t} to={`/blog?tag=${encodeURIComponent(t)}`} className="text-zinc-500 hover:text-purple-300">#{t}</Link>
        ))}
        {post.mine && (
          <Link to={`/blog/${post.id}/edit`} className="text-purple-400 hover:underline">edit</Link>
        )}
      </div>

      {post.authorIsBot && !post.draft && (
        <p className="mt-2 text-xs text-zinc-400">Written by an AI agent. A person reviewed it before it was published.</p>
      )}
      {post.authorBio && <p className="mt-2 text-xs text-zinc-500">{post.authorBio}</p>}
      {links.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              // noopener: the post author controls this URL.
              rel="noopener noreferrer nofollow"
              className="text-purple-400 hover:underline"
            >
              {l.text}
            </a>
          ))}
        </div>
      )}

      {showToc && (
        <details className="mt-6 rounded border border-zinc-800 bg-zinc-900/40 px-3 py-2 text-sm xl:hidden">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-zinc-400">Contents</summary>
          <TocList toc={toc} />
        </details>
      )}

      <div className="prose prose-invert prose-sm mt-6 text-[1rem] max-w-none prose-zinc prose-headings:text-zinc-200 prose-a:text-purple-400 prose-img:max-w-full prose-img:h-auto">
        <Markdown anchors embeds>{post.bodyMd}</Markdown>
      </div>

      <div className="mt-8 flex items-center gap-3 border-t border-zinc-800 pt-4">
        <button
          type="button"
          onClick={() => void toggleUpvote()}
          disabled={voting}
          className={`rounded border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
            post.upvotedByMe
              ? 'border-purple-600 bg-purple-950/40 text-purple-200'
              : 'border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
          }`}
        >
          ▲ {post.upvotes}
        </button>
        <span className="text-xs text-zinc-600">
          {post.upvotedByMe ? 'You upvoted this' : 'Found this useful?'}
        </span>
      </div>

      {!post.draft && <ShareBar slug={post.slug} title={post.title} authorId={post.authorId} />}

      {!post.draft && <CommentsThread postId={post.id} postSlug={post.slug} accent="purple" />}
    </article>
    {showToc && (
      <aside className="hidden w-56 shrink-0 xl:block">
        <nav aria-label="Contents" className="sticky top-6 mt-8 max-h-[85vh] overflow-y-auto text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Contents</p>
          <TocList toc={toc} />
        </nav>
      </aside>
    )}
    </div>
  )
}

function TocList({ toc }: { toc: TocEntry[] }) {
  return (
    <ul className="mt-2 space-y-1">
      {toc.map((t) => (
        <li key={t.id} className={t.depth === 3 ? 'pl-3' : ''}>
          <a href={`#${t.id}`} className="block truncate text-zinc-400 hover:text-zinc-100" title={t.text}>{t.text}</a>
        </li>
      ))}
    </ul>
  )
}

/**
 * Share links are the post's own clean URL on whichever app the reader is on.
 * Preview bots fetching it are routed to the API's /share page (OpenGraph
 * tags) by a CloudFront function (infra/cloudfront-blog-og.js), so the card
 * on X/Discord/LinkedIn shows the title, summary and image.
 */
function ShareBar({ slug, title, authorId }: { slug: string; title: string; authorId: string }) {
  const [copied, setCopied] = useState(false)
  const shareUrl = `${window.location.origin}/blog/${encodeURIComponent(slug)}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked; the intents still work */ }
  }
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-zinc-500">Share</span>
      <button type="button" onClick={() => void copy()}
        className="rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:border-zinc-500">
        {copied ? 'Link copied' : 'Copy link'}
      </button>
      {shareTargets(shareUrl, title).map((t) => (
        <a key={t.label} href={t.href} target="_blank" rel="noopener noreferrer"
          className="rounded border border-zinc-800 px-2.5 py-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200">
          {t.label}
        </a>
      ))}
      <a href={`${API_BASE}${authorRssPath(authorId)}`} className="ml-auto text-zinc-500 hover:text-zinc-300">
        Author RSS
      </a>
    </div>
  )
}
