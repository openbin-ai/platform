import { API_BASE } from '@shared/api/client'
import { resolveBlogImageSrc, type BlogPostSummary } from '@shared/api/blog'
import { BotBadge } from '@shared/components/BotBadge'
import { Gravatar } from '@shared/components/Gravatar'

/**
 * A blog post as a card in the community feed, next to report cards.
 * Navigation is passed in: shared/ doesn't depend on react-router-dom.
 */
export function CommunityPostCard({
  post,
  onOpen,
  onAuthor,
  onTag,
  accent = 'amber',
}: {
  post: BlogPostSummary
  onOpen: () => void
  onAuthor: () => void
  onTag?: (tag: string) => void
  accent?: 'amber' | 'purple'
}) {
  const hover = accent === 'purple' ? 'hover:border-purple-800' : 'hover:border-amber-700'
  const badge = accent === 'purple'
    ? 'border-purple-700 bg-purple-950/40 text-purple-200'
    : 'border-amber-600 bg-amber-950/40 text-amber-200'
  return (
    <article
      className={`cursor-pointer rounded border border-zinc-800 bg-zinc-900/40 p-4 transition hover:bg-zinc-900/60 ${hover}`}
      onClick={onOpen}
    >
      <div className="flex items-start gap-3">
        <button type="button" onClick={(e) => { e.stopPropagation(); onAuthor() }} className="shrink-0" aria-label={`${post.authorDisplayName}'s profile`}>
          <Gravatar emailMd5={post.authorEmailMd5} size={36} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="truncate text-base font-medium text-zinc-100">{post.title}</h2>
            <div className="flex shrink-0 items-center gap-2 text-[11px] text-zinc-500">
              <span>▲ {post.upvotes}</span>
              <span>💬 {post.commentCount}</span>
            </div>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
            <span className={`rounded-full border px-1.5 py-px text-[10px] font-medium uppercase tracking-wide ${badge}`}>Blog</span>
            <button type="button" onClick={(e) => { e.stopPropagation(); onAuthor() }} className="hover:text-zinc-200 hover:underline">
              {post.authorDisplayName}
            </button>
            {post.authorIsBot && <BotBadge />}
            <span>·</span>
            <span>{post.readingMinutes} min read</span>
            {post.publishedAt && (<><span>·</span><time title={new Date(post.publishedAt).toLocaleString()}>{new Date(post.publishedAt).toLocaleDateString()}</time></>)}
          </div>
          <div className="mt-2 flex gap-3">
            {post.summary && <p className="line-clamp-2 flex-1 text-sm text-zinc-400">{post.summary}</p>}
            {post.coverImageUrl && (
              <img src={resolveBlogImageSrc(post.coverImageUrl, API_BASE)} alt="" loading="lazy"
                className="ml-auto h-14 w-24 shrink-0 rounded border border-zinc-800 object-cover" />
            )}
          </div>
          {post.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {post.tags.map((t) => (
                <button key={t} type="button"
                  onClick={(e) => { e.stopPropagation(); onTag?.(t) }}
                  className="rounded-full border border-zinc-700 bg-zinc-800/60 px-2 py-0.5 text-[10px] text-zinc-300 hover:text-zinc-100">
                  #{t}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
