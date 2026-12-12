import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'
import { useDropdown } from './useDropdown'

// A canvas's tool rail: its buttons in one row, in groups, and the view menus at the far end. The
// buttons that do not fit in the width the pane has go into a "More" menu at the end of the row.

export interface RailItem {
  id: string
  /** Buttons of one group stand together, apart from the next group. */
  group: string
  icon: IconName
  label: string
  title: string
  /** A tool in use, or a mode that is on. */
  active?: boolean
  disabled?: boolean
  onClick: () => void
}

/** The space between groups, and between the last button and the More menu or the view menus, in px. */
const GAP_PX = 4

/**
 * How many items, from the first, fit in `available` px, given where each item's right edge lies in
 * a row of all of them: all when the last fits; else those that leave room for the More button.
 */
export function fittingCount(rightEdges: number[], available: number, moreWidth: number): number {
  if (rightEdges.length === 0 || rightEdges[rightEdges.length - 1] <= available) return rightEdges.length
  const room = available - GAP_PX - moreWidth
  return rightEdges.filter((edge) => edge <= room).length
}

/** The items in their groups, in order; each group a run of items with the same group. */
function grouped(items: RailItem[]): RailItem[][] {
  const groups: RailItem[][] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last[0].group === item.group) last.push(item)
    else groups.push([item])
  }
  return groups
}

function RailButton({ item, buttonRef }: { item: RailItem; buttonRef?: (element: HTMLButtonElement | null) => void }) {
  return (
    <button
      ref={buttonRef}
      className={item.active ? 'rail-button active' : 'rail-button'}
      aria-pressed={item.active}
      disabled={item.disabled}
      title={item.title}
      onClick={item.onClick}
    >
      <Icon name={item.icon} />
      {item.label}
    </button>
  )
}

/** The buttons that did not fit, as a menu: one row each, groups apart. */
function MoreMenu({ items }: { items: RailItem[] }) {
  const { open, setOpen, menuRef } = useDropdown()
  const anyActive = items.some((item) => item.active)
  return (
    <div className="menu" ref={menuRef}>
      <button
        className={open || anyActive ? 'rail-button active' : 'rail-button'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={`More: ${items.map((item) => item.label).join(', ')}`}
      >
        <Icon name="chevronDown" />More
      </button>
      {open && (
        <div className="menu-list rail-more" role="menu">
          {grouped(items).map((group, k) => (
            <Fragment key={group[0].id}>
              {k > 0 && <hr />}
              {group.map((item) => (
                <button
                  key={item.id}
                  role="menuitem"
                  className={item.active ? 'active' : undefined}
                  disabled={item.disabled}
                  title={item.title}
                  onClick={() => {
                    item.onClick()
                    setOpen(false)
                  }}
                >
                  <Icon name={item.icon} />
                  {item.label}
                </button>
              ))}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  )
}

export function ToolRail({ label, items, end }: { label: string; items: RailItem[]; end: ReactNode }) {
  const railRef = useRef<HTMLElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(items.length)

  // A hidden row of every button gives each one's right edge; the rail's width decides how many show.
  useLayoutEffect(() => {
    const rail = railRef.current!
    const fit = () => {
      const style = getComputedStyle(rail)
      const inner = rail.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const available = inner - endRef.current!.offsetWidth - GAP_PX
      const row = measureRef.current!
      const start = row.getBoundingClientRect().left
      const buttons = [...row.querySelectorAll<HTMLElement>('.rail-button')].slice(0, -1)
      const edges = buttons.map((button) => button.getBoundingClientRect().right - start)
      setShown(fittingCount(edges, available, moreRef.current!.offsetWidth))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(rail)
    return () => observer.disconnect()
  }, [items.length])

  const groups = (list: RailItem[]) =>
    grouped(list).map((group) => (
      <div key={group[0].id} className="rail-group" role="group" aria-label={group[0].group}>
        {group.map((item) => (
          <RailButton key={item.id} item={item} />
        ))}
      </div>
    ))
  const overflow = items.slice(shown)
  return (
    <nav className="tool-rail" aria-label={label} ref={railRef}>
      {groups(items.slice(0, shown))}
      {overflow.length > 0 && (
        <div className="rail-group">
          <MoreMenu items={overflow} />
        </div>
      )}
      <div className="rail-group view" ref={endRef}>
        {end}
      </div>
      <div className="rail-measure" aria-hidden="true" ref={measureRef}>
        {groups(items)}
        <div className="rail-group" ref={moreRef}>
          <button className="rail-button" tabIndex={-1}>
            <Icon name="chevronDown" />More
          </button>
        </div>
      </div>
    </nav>
  )
}
