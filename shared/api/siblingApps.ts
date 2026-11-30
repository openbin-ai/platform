// OpenAPK and OpenBin share one backend and one account, so /api/projects
// returns every kind. Each app lists only its own kinds and links to the
// other for the rest; this module answers "where is the other app" and
// "which kinds are mine".

import { useEffect, useState } from 'react'
import { API_BASE } from './client'

export type AppId = 'openbin' | 'openapk'

/** APK projects belong to OpenAPK; everything else (BIN, SCRIPT) to OpenBin. */
export function belongsToApp(kind: string | null | undefined, app: AppId): boolean {
  return app === 'openapk' ? kind === 'APK' : kind !== 'APK'
}

const HOSTED: Record<AppId, string> = {
  openbin: 'https://app.openbin.ai',
  openapk: 'https://openapk.ai',
}

type PublicConfig = { openbinWebUrl?: string | null; openapkWebUrl?: string | null }

// One request per page load. A self-hosted install answers with its own
// hostnames; if the call fails the hosted URLs are the best guess.
let cached: Promise<PublicConfig> | null = null

function publicConfig(): Promise<PublicConfig> {
  if (!cached) {
    cached = fetch(`${API_BASE}/api/public/config`)
      .then((r) => (r.ok ? (r.json() as Promise<PublicConfig>) : {}))
      .catch(() => ({}))
  }
  return cached
}

/** Base URL of the other web app, no trailing slash. */
export function useAppUrl(app: AppId): string {
  const [url, setUrl] = useState(HOSTED[app])
  useEffect(() => {
    let cancelled = false
    void publicConfig().then((c) => {
      const v = app === 'openbin' ? c.openbinWebUrl : c.openapkWebUrl
      if (!cancelled && v) setUrl(v.replace(/\/+$/, ''))
    })
    return () => { cancelled = true }
  }, [app])
  return url
}
