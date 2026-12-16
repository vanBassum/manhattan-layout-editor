import type { Schemas } from "@/api/client"
import { ListButton } from "@/viewer/panel/ListButton"

interface Props {
  history: Schemas["ProjectHistory"]
  /** The version that is on the screen. */
  shown: number | undefined
  onShow: (version: number) => void
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
})

export function HistoryList({ history, shown, onShow }: Props) {
  return (
    <ol>
      {history.versions.map(({ number, summary, createdAt }) => (
        <li key={number}>
          <ListButton
            aria-current={number === shown}
            onClick={() => onShow(number)}
            className="justify-start"
          >
            <span className="w-6 shrink-0 text-right text-muted-foreground tabular-nums">
              {number}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block wrap-break-word">{summary}</span>
              <span className="block text-[0.6875rem] font-normal text-muted-foreground">
                {timeFormat.format(new Date(createdAt))}
                {number === history.version && " · current"}
              </span>
            </span>
          </ListButton>
        </li>
      ))}
    </ol>
  )
}
