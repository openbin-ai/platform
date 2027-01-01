import type { LinkComponent } from '../docs/types'

/** Unknown address. RouteMeta marks it noindex, so search engines drop it. */
export function NotFoundPage({ Link }: { Link: LinkComponent }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-center">
      <h1 className="text-xl font-semibold text-zinc-100">Page not found</h1>
      <p className="mt-2 text-sm text-zinc-400">Nothing lives at this address. It may have moved or been removed.</p>
      <Link to="/" className="mt-4 inline-block text-sm text-zinc-300 underline hover:text-zinc-100">
        Go to the home page
      </Link>
    </main>
  )
}
