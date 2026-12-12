import type { ReactNode } from 'react'
import { Icon } from './icons'

interface SidePanelProps {
  side: 'left' | 'right'
  /** Names the panel in its head and on the strip it folds into. */
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/**
 * A panel beside the canvas, with a head whose button folds it away towards its own edge. Folded, it
 * leaves a narrow strip with its title that opens it again.
 */
export function SidePanel({ side, title, open, onOpenChange, children }: SidePanelProps) {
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
    <aside className="sidebar">
      <div className={`sidebar-head ${side}`}>
        <span className="sidebar-head-title">{title}</span>
        <button className="icon-button" title={`Hide the ${title} panel`} aria-label={`Hide the ${title} panel`} onClick={() => onOpenChange(false)}>
          <Icon name={towardsEdge} />
        </button>
      </div>
      {children}
    </aside>
  )
}
