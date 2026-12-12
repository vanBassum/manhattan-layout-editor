import { Icon, type IconName } from './icons'
import type { View } from './preferences'

const VIEWS: { view: View; icon: IconName; label: string; title: string }[] = [
  { view: 'schematic', icon: 'schematic', label: 'Schematic', title: 'Draw and check the schematic' },
  { view: 'pcb', icon: 'grid', label: 'PCB', title: 'Lay out the board' },
  { view: 'simulation', icon: 'wave', label: 'Simulation', title: 'Simulate the schematic' },
]

/** The bar on the left that picks the view in the middle; one view is shown at a time. */
export function ViewBar({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <nav className="view-bar" aria-label="Views">
      {VIEWS.map((v) => (
        <button
          key={v.view}
          className={v.view === view ? 'active' : ''}
          aria-current={v.view === view ? 'page' : undefined}
          title={v.title}
          onClick={() => onChange(v.view)}
        >
          <Icon name={v.icon} />
          <span>{v.label}</span>
        </button>
      ))}
    </nav>
  )
}
