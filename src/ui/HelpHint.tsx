import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './icons'

/**
 * What a setting or a part of the screen is for, shown on hovering its ⓘ rather than as text among
 * the controls. Keep `text` to one or two short lines; `facts` give values worth knowing beside it.
 */
export interface Help {
  title: string
  icon?: IconName
  text: ReactNode
  facts?: { label: string; value: string }[]
}

const OPEN_DELAY = 250
const CLOSE_DELAY = 120
const CARD_WIDTH = 352
const GAP = 10

/** The card a HelpHint opens. */
export function HelpCard({ help }: { help: Help }) {
  return (
    <>
      <div className="help-card-head">
        {help.icon && (
          <span className="help-card-icon">
            <Icon name={help.icon} />
          </span>
        )}
        <div>
          <p className="help-card-title">{help.title}</p>
          <p className="help-card-text">{help.text}</p>
        </div>
      </div>
      {help.facts && help.facts.length > 0 && (
        <dl className="help-card-facts">
          {help.facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

/**
 * Where the card goes: inside a side panel (an <aside>) it opens from the panel's edge that faces the
 * middle, over the view, so it never covers the controls; elsewhere below the hint.
 */
function place(trigger: DOMRect, panel: DOMRect | undefined, card: { width: number; height: number }) {
  const { innerWidth, innerHeight } = window
  const clampTop = (top: number) => Math.max(GAP, Math.min(top, innerHeight - card.height - GAP))
  const clampLeft = (left: number) => Math.max(GAP, Math.min(left, innerWidth - card.width - GAP))
  if (panel) {
    const towardsLeft = panel.left + panel.width / 2 > innerWidth / 2
    return { left: clampLeft(towardsLeft ? panel.left - GAP - card.width : panel.right + GAP), top: clampTop(trigger.top - 8) }
  }
  const below = trigger.bottom + 6
  return { left: clampLeft(trigger.left), top: below + card.height > innerHeight - GAP ? clampTop(trigger.top - 6 - card.height) : below }
}

/**
 * A label with an ⓘ beside it that, hovered or focused, opens a card that explains it. Without
 * children it is the ⓘ alone, e.g. beside a section's title.
 */
export function HelpHint({ help, children }: { help: Help; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ left: number; top: number }>()
  const triggerRef = useRef<HTMLSpanElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(undefined)

  const later = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(next), delay)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useLayoutEffect(() => {
    if (!open) return setAt(undefined)
    const trigger = triggerRef.current
    const card = cardRef.current
    if (!trigger || !card) return
    const panel = trigger.closest('aside')?.getBoundingClientRect()
    setAt(place(trigger.getBoundingClientRect(), panel, { width: card.offsetWidth, height: card.offsetHeight }))
  }, [open])

  useEffect(() => {
    if (!open) return
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const hide = () => setOpen(false)
    window.addEventListener('keydown', close)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('scroll', hide, true)
    }
  }, [open])

  return (
    <>
      <span
        ref={triggerRef}
        className={children ? 'help-hint' : 'help-hint bare'}
        tabIndex={0}
        aria-label={children ? undefined : `About ${help.title}`}
        aria-expanded={open}
        onPointerEnter={() => later(true, OPEN_DELAY)}
        onPointerLeave={() => later(false, CLOSE_DELAY)}
        onFocus={() => later(true, 0)}
        onBlur={() => later(false, 0)}
      >
        {children}
        <Icon name="info" />
      </span>
      {open &&
        createPortal(
          <div
            ref={cardRef}
            className="help-card"
            role="tooltip"
            style={{ width: CARD_WIDTH, left: at?.left ?? -9999, top: at?.top ?? 0, visibility: at ? 'visible' : 'hidden' }}
            onPointerEnter={() => window.clearTimeout(timer.current)}
            onPointerLeave={() => later(false, CLOSE_DELAY)}
          >
            <HelpCard help={help} />
          </div>,
          document.body,
        )}
    </>
  )
}
