import { Icon } from './icons'
import type { RightPane } from './preferences'

/** Picks what the pane beside the schematic shows; pressing the one shown hides the pane, so the schematic has the width. */
export function RightPaneSwitch({ pane, onChange }: { pane: RightPane; onChange: (pane: RightPane) => void }) {
  const choice = (shows: Exclude<RightPane, 'none'>, icon: 'grid' | 'wave', label: string) => (
    <button
      className={pane === shows ? 'active' : ''}
      aria-pressed={pane === shows}
      title={pane === shows ? `Hide the ${label}, so the schematic has the width` : `Show the ${label} beside the schematic`}
      onClick={() => onChange(pane === shows ? 'none' : shows)}
    >
      <Icon name={icon} />
      {label}
    </button>
  )
  return (
    <div className="view-switch" role="group" aria-label="Right pane">
      {choice('pcb', 'grid', 'PCB layout')}
      {choice('simulation', 'wave', 'Simulation')}
    </div>
  )
}
