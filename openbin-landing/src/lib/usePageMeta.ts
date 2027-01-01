import { useEffect } from 'react'
import { applyPageMeta } from '../../../shared/seo/dom'

/** Per-route title, description, canonical and robots tags. */
export function usePageMeta({ title, description, path, noindex }: {
  title: string
  description?: string
  path?: string
  noindex?: boolean
}) {
  useEffect(() => {
    applyPageMeta({ title, description, canonical: path, noindex })
  }, [title, description, path, noindex])
}
