import {
  Bot, Camera, Database, DoorOpen, FileText, Globe, Highlighter, KeyRound, MessagesSquare,
  Microchip, PenLine, ScanSearch, Waypoints, Wrench, type LucideIcon,
} from 'lucide-react'

export type RightTab =
  | 'analysis' | 'ask' | 'report' | 'gallery' | 'highlights' | 'renames' | 'crypto' | 'callchain'
  | 'network' | 'dbs' | 'entrypoints' | 'native' | 'tools' | 'chat'

// Grouped by what the analyst is doing: ask, find, write up, everything else.
export const PANEL_GROUPS: [RightTab, string, LucideIcon][][] = [
  [['analysis', 'Analysis', ScanSearch], ['ask', 'BINNY', Bot]],
  [
    ['entrypoints', 'Entry points', DoorOpen], ['network', 'Network', Globe], ['crypto', 'Crypto', KeyRound],
    ['dbs', 'Databases', Database], ['native', 'Native', Microchip], ['callchain', 'Call chain', Waypoints],
  ],
  [['renames', 'Renames', PenLine], ['highlights', 'Highlights', Highlighter], ['gallery', 'Gallery', Camera], ['report', 'Report', FileText]],
  [['chat', 'Team chat', MessagesSquare], ['tools', 'Tools', Wrench]],
]

export const PANEL_TITLES = Object.fromEntries(PANEL_GROUPS.flat().map(([id, label]) => [id, label])) as Record<RightTab, string>
