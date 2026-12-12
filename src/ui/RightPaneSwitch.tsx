import { Icon, type IconName } from './icons'
import type { RightPane } from './preferences'

interface ViewSwitchProps {
  schematicShown: boolean
  onSchematicChange: (shown: boolean) => void
  /** What the pane beside the schematic shows. */
  pane: RightPane
  onPaneChange: (pane: RightPane) => void
}

/**
 * Switches the schematic and the pane beside it (the PCB or the simulation) on and off; pressing what
 * is shown hides it, so the other has the width. The last pane shown stays.
 */
export function RightPaneSwitch({ schematicShown, onSchematicChange, pane, onPaneChange }: ViewSwitchProps) {
  const button = (shown: boolean, icon: IconName, label: string, onPress: () => void) => {
    const alone = shown && (label === 'Schematic' ? pane === 'none' : !schematicShown)
    return (
      <button
        className={shown ? 'active' : ''}
        aria-pressed={shown}
        title={alone ? `The ${label} is all that is shown, so it stays` : shown ? `Hide the ${label}, so the rest has the width` : `Show the ${label}`}
        onClick={() => !alone && onPress()}
      >
        <Icon name={icon} />
        {label}
      </button>
    )
  }
  return (
    <div className="view-switch" role="group" aria-label="Panes">
      {button(schematicShown, 'schematic', 'Schematic', () => onSchematicChange(!schematicShown))}
      {button(pane === 'pcb', 'grid', 'PCB layout', () => onPaneChange(pane === 'pcb' ? 'none' : 'pcb'))}
      {button(pane === 'simulation', 'wave', 'Simulation', () => onPaneChange(pane === 'simulation' ? 'none' : 'simulation'))}
    </div>
  )
}
