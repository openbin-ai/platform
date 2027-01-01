import type { ComponentType, ReactNode } from 'react'

// Optional, deployment-local additions to the app. Any module dropped into
// src/local/ can export `settings` (extra tabs for the Settings page) and
// `profileBanners` (components shown above a researcher's profile card).
// The folder is not part of the repository and is normally absent, in which
// case the glob below matches nothing and the app is unchanged.
export type SettingsExtension = {
  /** Route segment under /settings, e.g. "example" for /settings/example. */
  path: string
  /** Tab label. */
  label: string
  element: ReactNode
  /** Optional hook: return false to hide the tab, e.g. while a feature is switched off. */
  useVisible?: () => boolean
}

/** Rendered above the profile card; return null to show nothing. */
export type ProfileBanner = ComponentType<{ userId: string }>

type LocalModule = { settings?: SettingsExtension[]; profileBanners?: ProfileBanner[] }

const modules = import.meta.glob<LocalModule>('./local/*.tsx', { eager: true })

export const settingsExtensions: SettingsExtension[] = Object.values(modules).flatMap((m) => m.settings ?? [])

export const profileBanners: ProfileBanner[] = Object.values(modules).flatMap((m) => m.profileBanners ?? [])
