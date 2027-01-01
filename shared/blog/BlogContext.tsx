import { createContext, useContext, type ComponentType, type ReactNode } from 'react'

/**
 * What the shared blog pages need from the app hosting them.
 *
 * The markdown renderer can't live in shared/: it pulls Shiki through subpath
 * imports (`shiki/core`), and shared/ can only import deps each app aliases
 * by exact name. So each app owns a Markdown component and hands it in here.
 */
export type BlogMarkdown = ComponentType<{
  children: string
  anchors?: boolean
  embeds?: boolean
  onBlocks?: (lines: number[]) => void
}>

/**
 * The router, injected: shared/ never imports react-router-dom (each app owns
 * its copy; see shared/docs/types.ts for the same pattern). The apps pass
 * react-router's own Link and hooks, which satisfy these narrower types.
 */
export type BlogRouter = {
  Link: ComponentType<{ to: string; className?: string; title?: string; children?: ReactNode }>
  useParams: () => Readonly<Record<string, string | undefined>>
  useNavigate: () => (to: string, opts?: { replace?: boolean }) => void
  useSearchParams: () => [URLSearchParams, (next: URLSearchParams, opts?: { replace?: boolean }) => void]
}

export type BlogHost = {
  Markdown: BlogMarkdown
  router: BlogRouter
  /** Shown in the tab title ("Post — OpenBin"). */
  appName: string
}

const Ctx = createContext<BlogHost | null>(null)

export function BlogProvider({ value, children }: { value: BlogHost; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useBlogHost(): BlogHost {
  const v = useContext(Ctx)
  if (!v) throw new Error('Blog pages must be rendered inside <BlogProvider>')
  return v
}
