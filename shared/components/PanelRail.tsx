import type { LucideIcon } from 'lucide-react'

export type PanelGroups<Id extends string> = [Id, string, LucideIcon][][]

/** Every workspace panel, always visible. Clicking the open one closes it. */
export function PanelRail<Id extends string>({ groups, active, onPick }: {
  groups: PanelGroups<Id>
  active: Id | null
  onPick: (id: Id) => void
}) {
  return (
    <nav aria-label="Panels" data-capture-hide className="flex w-[104px] shrink-0 flex-col overflow-y-auto border-l border-zinc-800 bg-zinc-950 py-1">
      {groups.map((group, i) => (
        <div key={i} className={i > 0 ? 'mt-1 border-t border-zinc-800 pt-1' : undefined}>
          {group.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => onPick(id)}
              aria-pressed={active === id}
              className={`flex h-7 w-full items-center gap-2 pl-2.5 pr-1 text-left text-xs ${
                active === id ? 'bg-zinc-800 font-medium text-zinc-50' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100'
              }`}
            >
              <Icon size={14} className={`shrink-0 ${active === id ? 'text-purple-300' : ''}`} aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
