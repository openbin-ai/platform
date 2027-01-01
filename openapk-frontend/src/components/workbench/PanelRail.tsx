import { PanelRail as Rail } from '@shared/components/PanelRail'
import { PANEL_GROUPS, type RightTab } from './panels'

export function PanelRail({ active, onPick }: { active: RightTab | null; onPick: (tab: RightTab) => void }) {
  return <Rail groups={PANEL_GROUPS} active={active} onPick={onPick} />
}
