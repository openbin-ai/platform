import {
  Bot, Camera, Cpu, FileText, Globe, Highlighter, KeyRound, MessagesSquare, PackageOpen,
  PenLine, Quote, ScanSearch, Spline, Waypoints, Wrench,
} from 'lucide-react'
import type { PanelGroups } from '@shared/components/PanelRail'

export type SidePanelKind =
  | 'xrefs' | 'chain' | 'network' | 'ask' | 'ai' | 'crypto'
  | 'renames' | 'report' | 'gallery' | 'highlights'
  | 'strings' | 'imports' | 'tools' | 'chat' | 'memory'

// Grouped by what the analyst is doing: ask, find, write up, everything else.
// Same order and names as OpenAPK's workbench/panels.ts where both have it.
export const PANEL_GROUPS: PanelGroups<SidePanelKind> = [
  [['ai', 'Analysis', ScanSearch], ['ask', 'BINNY', Bot]],
  [
    ['xrefs', 'Xrefs', Spline], ['chain', 'Call chain', Waypoints], ['strings', 'Strings', Quote],
    ['imports', 'Imports', PackageOpen], ['network', 'Network', Globe], ['crypto', 'Crypto', KeyRound],
    ['memory', 'Memory', Cpu],
  ],
  [['renames', 'Renames', PenLine], ['highlights', 'Highlights', Highlighter], ['gallery', 'Gallery', Camera], ['report', 'Report', FileText]],
  [['chat', 'Team chat', MessagesSquare], ['tools', 'Tools', Wrench]],
]

/** The memory map describes the primary binary, so attached samples lack it. */
export const PANEL_GROUPS_NO_MEMORY = PANEL_GROUPS.map((g) => g.filter(([id]) => id !== 'memory'))

export const PANEL_TITLES = Object.fromEntries(
  PANEL_GROUPS.flat().map(([id, label]) => [id, label]),
) as Record<SidePanelKind, string>
