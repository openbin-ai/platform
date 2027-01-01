import { useCallback, useRef } from 'react'
import { useAuth } from 'react-oidc-context'
import { runtimeConfig } from '../config/runtime'

// Both openapk.ai and openbin.ai talk to the same Spring Boot backend, so
// this base URL is shared. In prod each frontend sets VITE_API_BASE to the
// public api domain (eg `https://api.openapk.ai`); a self-hosted install
// overrides it at runtime through /openbin-config.js (see
// shared/config/runtime.ts); dev falls back to the local backend.
//
// Exported so report download / print views can build raw fetch URLs for
// non-JSON responses — useApi parses content-type and expects JSON/text, so
// blob endpoints bypass it.
export const API_BASE = runtimeConfig().apiBase

export class ApiError extends Error {
  readonly status: number
  /** What the backend wrote for the user, or null when it gave no reason. */
  readonly reason: string | null
  constructor(status: number, message: string, reason: string | null = null) {
    super(reason ?? message)
    this.name = 'ApiError'
    this.status = status
    this.reason = reason
  }
}

/** The reason the backend wrote for the user, when the error body has one. */
function serverReason(body: string): string | null {
  try {
    const { message, detail } = JSON.parse(body) as { message?: string; detail?: string }
    return message || detail || null
  } catch {
    return null
  }
}

export function useApi() {
  const auth = useAuth()
  // Never attach an expired token. The OIDC user is rehydrated from
  // localStorage, so after the Keycloak session dies overnight we can hold a
  // dead access token — and Spring validates any Bearer header it sees, even
  // on permitAll endpoints, so sending it 401s public pages that would have
  // worked anonymously. StaleSessionRecovery handles renewing/clearing the
  // stale session itself.
  const user = auth.user
  // The callback changes identity when the caller signs in, out, or recovers
  // from an expired session, but NOT on a routine token renewal. Around a
  // hundred effects list it as a dependency, so a new identity per renewal
  // re-ran all of them and reset open workspaces every few minutes.
  const userRef = useRef(user)
  userRef.current = user
  const identity = user && !user.expired ? user.profile.sub : ''

  return useCallback(
    async <T = unknown>(path: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers)
      const u = userRef.current
      const token = u && !u.expired ? u.access_token : undefined
      if (token) headers.set('Authorization', `Bearer ${token}`)
      // Don't set Content-Type for FormData — the browser must set it with the
      // multipart boundary. Only default to JSON for plain string/blob bodies.
      if (init?.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json')
      }
      const resp = await fetch(`${API_BASE}${path}`, { ...init, headers })
      if (!resp.ok) {
        const text = await resp.text().catch(() => '')
        throw new ApiError(
          resp.status,
          `${resp.status} ${resp.statusText}${text ? ': ' + text : ''}`,
          serverReason(text),
        )
      }
      if (resp.status === 204) return undefined as T
      const ct = resp.headers.get('content-type') ?? ''
      if (ct.includes('application/json')) return (await resp.json()) as T
      return (await resp.text()) as unknown as T
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identity],
  )
}
