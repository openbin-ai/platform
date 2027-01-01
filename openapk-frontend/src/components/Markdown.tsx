import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { createSlugger } from '@shared/api/headings'
import { rehypeBlockLines } from '@shared/api/scrollSync'
import { EMBED_HOSTS, embedForLink, embedForText, type Embed } from '@shared/api/embeds'
import { EmbedCard } from '@shared/blog/BlogEmbeds'
import { HIGHLIGHT_LANGS, langFromClassName, type HighlightLang } from '@shared/api/markdownLang'
import { API_BASE } from '@shared/api/client'
import { resolveBlogImageSrc } from '@shared/api/blog'

/**
 * COPY of openbin-frontend/src/components/Markdown.tsx — keep the two in
 * step. It cannot move to shared/ (Shiki subpath imports; see BlogContext).
 *
 * Markdown with syntax-highlighted code blocks.
 *
 * Report sections and blog posts both render user-written markdown, and both
 * are full of code — that's the whole subject matter. Until now a fenced
 * block came out as undifferentiated grey text in a <pre>, which is a poor
 * showing for a reverse-engineering site.
 *
 * Highlighting is async (Shiki loads its WASM engine and grammars on demand),
 * so each block renders as plain text first and upgrades in place. That keeps
 * the post readable immediately instead of blocking paint on a ~1MB engine
 * download, and means a highlighting failure degrades to plain code rather
 * than an empty box.
 *
 * The highlighter is shared across every block on the page via a module-level
 * promise, so N code blocks cost one engine load.
 */

type Loaded = {
  codeToHtml: (code: string, opts: { lang: string; themes: Record<string, string>; defaultColor: 'dark' }) => string
}

let highlighterPromise: Promise<Loaded> | null = null

async function getHighlighter(): Promise<Loaded> {
  if (highlighterPromise) return highlighterPromise
  highlighterPromise = (async () => {
    const { createHighlighter } = await import('shiki')
    return createHighlighter({
      themes: ['github-dark-default', 'github-light-default'],
      langs: [...HIGHLIGHT_LANGS],
    }) as unknown as Promise<Loaded>
  })()
  return highlighterPromise
}

function CodeBlock({ code, lang }: { code: string; lang: HighlightLang | null }) {
  const [html, setHtml] = useState<string | null>(null)

  useEffect(() => {
    if (!lang) return
    let alive = true
    void (async () => {
      try {
        const hl = await getHighlighter()
        const out = hl.codeToHtml(code, {
          lang,
          themes: { dark: 'github-dark-default', light: 'github-light-default' },
          defaultColor: 'dark',
        })
        if (alive) setHtml(out)
      } catch {
        // Leave the plain-text rendering in place.
      }
    })()
    return () => { alive = false }
  }, [code, lang])

  if (html) {
    // Shiki's output is generated from `code` by a tokenizer that emits only
    // <pre>/<span> with class + style attributes — it never passes source
    // text through as markup, so this is not a route from post content to
    // arbitrary HTML.
    return (
      <div
        className="shiki-block overflow-x-auto rounded border border-zinc-800 text-[12.5px] [&>pre]:!bg-zinc-950 [&>pre]:p-3"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  }

  return (
    <pre className="overflow-x-auto rounded border border-zinc-800 bg-zinc-950 p-3 text-[12.5px] text-zinc-300">
      <code>{code}</code>
    </pre>
  )
}

/**
 * `prose` classes are supplied by the caller so each surface keeps its own
 * typography scale; this component only owns code rendering and the image
 * hook that report views already use for signed media URLs.
 */
function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

/** Minimal hast shape react-markdown hands components as `node`. */
type HastNode = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] }

function hastText(n: HastNode): string {
  if (n.type === 'text') return n.value ?? ''
  return (n.children ?? []).map(hastText).join('')
}

/** A paragraph that is just one bare link or one bare hash → its embed. */
function paragraphEmbed(node: HastNode | undefined, hosts: string[]): Embed | null {
  const kids = (node?.children ?? []).filter((c) => !(c.type === 'text' && !(c.value ?? '').trim()))
  if (kids.length !== 1) return null
  const only = kids[0]
  if (only.type === 'element' && only.tagName === 'a' && typeof only.properties?.href === 'string') {
    return embedForLink(only.properties.href, hastText(only), hosts)
  }
  if (only.type === 'text') return embedForText(only.value ?? '')
  return null
}

export function Markdown({
  children,
  img,
  anchors = false,
  embeds = false,
  onBlocks,
}: {
  children: string
  img?: (props: { src?: string; alt?: string }) => ReactNode
  /**
   * Give headings ids + hover links (#) matching extractToc(). Only for a
   * page that renders ONE document, or ids would collide.
   */
  anchors?: boolean
  /** Bare project/report links and SHA-256 lines become cards (blog posts). */
  embeds?: boolean
  /** Source line of each top-level block, for the editor's scroll sync. */
  onBlocks?: (lines: number[]) => void
}) {
  const hosts = embeds && typeof window !== 'undefined'
    ? [...EMBED_HOSTS, window.location.host.toLowerCase()]
    : EMBED_HOSTS
  // Fresh per render: headings render in document order, same as extractToc.
  const slug = createSlugger()
  const headingComponents = anchors
    ? Object.fromEntries(HEADINGS.map((Tag) => [Tag, ({ children: kids }: { children?: ReactNode }) => {
        const id = slug(textOf(Children.toArray(kids)))
        return (
          <Tag id={id} className="group scroll-mt-20">
            {kids}
            <a href={`#${id}`} aria-label="Link to this section"
              className="ml-2 text-zinc-600 no-underline opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100">#</a>
          </Tag>
        )
      }]))
    : {}
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={onBlocks ? [[rehypeBlockLines, onBlocks]] : []}
      components={{
        ...headingComponents,
        ...(embeds ? {
          p({ node, children: kids }: { node?: HastNode; children?: ReactNode }) {
            const e = paragraphEmbed(node, hosts)
            return e ? <EmbedCard embed={e} /> : <p>{kids}</p>
          },
        } : {}),
        // Wide disassembly tables scroll on their own instead of the page.
        table({ children: kids }: { children?: ReactNode }) {
          return <div className="overflow-x-auto"><table>{kids}</table></div>
        },
        // react-markdown hands inline code and fenced blocks to the same
        // component; only fenced blocks carry a language class, and inline
        // code has no newlines. Treat everything else as inline.
        code({ className, children: kids, ...props }: { className?: string; children?: ReactNode }) {
          const text = String(kids ?? '')
          const lang = langFromClassName(className)
          if (!className && !text.includes('\n')) {
            return (
              <code className="rounded bg-zinc-800 px-1 py-0.5 text-zinc-200" {...props}>
                {kids}
              </code>
            )
          }
          return <CodeBlock code={text.replace(/\n$/, '')} lang={lang} />
        },
        // A fenced block arrives wrapped in <pre>; CodeBlock renders its own,
        // so unwrap to avoid nesting one inside another.
        pre({ children: kids }: { children?: ReactNode }) {
          return <>{kids}</>
        },
        // Blog images are stored API-relative; resolve against the API origin.
        // Callers with their own hook (signed report media) keep it.
        img: (img ?? (({ src, alt }: { src?: string; alt?: string }) => (
          <img src={resolveBlogImageSrc(src, API_BASE)} alt={alt ?? ''} loading="lazy" />
        ))) as never,
      }}
    >
      {children}
    </ReactMarkdown>
  )
}
