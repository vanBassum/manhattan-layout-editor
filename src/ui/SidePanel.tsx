import type { ReactNode } from 'react'
import { Icon } from './icons'

interface SidePanelProps {
  side: 'left' | 'right'
  /** Names the panel in its head and on the strip it folds into. */
  title: string
  /** Beside the title, e.g. a count. */
  detail?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/**
 * A panel beside the view: one card with a head that names it and folds it away towards its own edge,
 * and a body that scrolls. Folded, it leaves a narrow strip with its title that opens it again.
 */
export function SidePanel({ side, title, detail, open, onOpenChange, children }: SidePanelProps) {
  // The arrow points the way the panel goes: towards its edge to fold, back from it to open.
  const towardsEdge = side === 'left' ? 'chevronLeft' : 'chevronRight'
  const awayFromEdge = side === 'left' ? 'chevronRight' : 'chevronLeft'
  if (!open) {
    return (
      <button className={`sidebar-strip ${side}`} title={`Show the ${title} panel`} aria-label={`Show the ${title} panel`} onClick={() => onOpenChange(true)}>
        <Icon name={awayFromEdge} />
        <span className="sidebar-strip-title">{title}</span>
      </button>
    )
  }
  return (
    <aside className={`sidebar ${side}`} aria-label={title}>
      <div className="sidebar-head">
        <h2 className="sidebar-head-title">{title}</h2>
        {detail && <span className="sidebar-head-detail">{detail}</span>}
        <button className="icon-button" title={`Hide the ${title} panel`} aria-label={`Hide the ${title} panel`} onClick={() => onOpenChange(false)}>
          <Icon name={towardsEdge} />
        </button>
      </div>
      <div className="sidebar-body">{children}</div>
    </aside>
  )
}
