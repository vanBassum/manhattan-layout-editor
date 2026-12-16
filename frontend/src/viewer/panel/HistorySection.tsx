import type { Schemas } from "@/api/client"
import { ListButton } from "@/viewer/panel/ListButton"
import { PanelSection } from "@/viewer/panel/PanelSection"

interface Props {
  history: Schemas["ProjectHistory"]
  /** The version that is on the screen. */
  shown: number | undefined
  onShow: (version: number) => void
  /** Under another name the browser remembers apart whether it is open. */
  id?: string
  isOpenAtFirst?: boolean
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
})

export function HistorySection({
  history,
  shown,
  onShow,
  id = "history",
  isOpenAtFirst,
}: Props) {
  return (
    <PanelSection id={id} title="History" isOpenAtFirst={isOpenAtFirst}>
      <ol className="-mx-1.5">
        {history.versions.map(({ number, summary, createdAt }) => (
          <li key={number}>
            <ListButton
              aria-current={number === shown}
              onClick={() => onShow(number)}
              className="items-baseline justify-start"
            >
              <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">
                {number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word">{summary}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {timeFormat.format(new Date(createdAt))}
                  {number === history.version && " · current"}
                </span>
              </span>
            </ListButton>
          </li>
        ))}
      </ol>
    </PanelSection>
  )
}
