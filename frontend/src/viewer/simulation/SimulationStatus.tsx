import { cn } from "cn"
import { Gauge, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  isWarning,
  kindNames,
  type Details,
  type Notice,
  type NoticeKind,
  type Report,
  type Status,
} from "@/viewer/simulation/status"

const dots: Record<Status["look"], string> = {
  good: "bg-good",
  warning: "bg-warning",
  bad: "bg-destructive",
  idle: "bg-muted-foreground/50",
}

const inks: Record<NoticeKind, string> = {
  failed: "text-destructive",
  input: "text-destructive",
  outdated: "text-foreground",
  uncertain: "text-warning",
  limit: "text-warning",
  note: "text-muted-foreground",
}

const order: NoticeKind[] = [
  "failed",
  "input",
  "outdated",
  "uncertain",
  "limit",
  "note",
]

/**
 * Beside Run and Save: whether the simulation can be trusted, with all that there is to know about it in one place,
 * and what it calculated.
 */
export function SimulationStatus({
  report,
  isBusy,
}: {
  report: Report
  /** Whether it is being measured now. */
  isBusy: boolean
}) {
  const { notices, details, retry } = report
  const status = shownStatus(report, isBusy)
  const warnings = notices.filter(isWarning)
  const isBad = warnings.some(
    ({ kind }) => kind === "failed" || kind === "input"
  )
  return (
    <>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              aria-label={`Measurement: ${status.name}`}
              className="font-normal text-muted-foreground"
            >
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  dots[status.look]
                )}
              />
              {status.name}
              {warnings.length > 0 && (
                <span
                  aria-label={`${warnings.length} to look at`}
                  className={cn(
                    "flex items-center gap-0.5 pl-1.5 font-medium",
                    isBad ? "text-destructive" : "text-warning"
                  )}
                >
                  <TriangleAlert />
                  {warnings.length}
                </span>
              )}
            </Button>
          }
        />
        <PopoverContent
          align="end"
          className="max-h-[70vh] w-96 gap-3 overflow-y-auto"
        >
          <PopoverTitle>{status.name}</PopoverTitle>
          {notices.length === 0 ? (
            <p className="text-muted-foreground">Nothing to report.</p>
          ) : (
            order.map((kind) => (
              <Notices
                key={kind}
                kind={kind}
                notices={notices.filter((notice) => notice.kind === kind)}
              />
            ))
          )}
          {retry && (
            <Button variant="outline" className="self-start" onClick={retry}>
              Measure again
            </Button>
          )}
        </PopoverContent>
      </Popover>
      <DetailsButton details={details} />
    </>
  )
}

/** What the button says, from what is going on now. */
function shownStatus({ status, notices }: Report, isBusy: boolean): Status {
  if (isBusy) {
    return { name: "Measuring", look: "idle" }
  }
  if (notices.some(({ kind }) => kind === "outdated")) {
    return { name: "Outdated", look: "warning" }
  }
  if (status) {
    return status
  }
  return notices.some(({ kind }) => kind === "failed")
    ? { name: "Failed", look: "bad" }
    : { name: "Not measured", look: "idle" }
}

function Notices({ kind, notices }: { kind: NoticeKind; notices: Notice[] }) {
  if (notices.length === 0) {
    return null
  }
  return (
    <section aria-label={kindNames[kind]}>
      <h3 className="pb-0.5 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        {kindNames[kind]}
      </h3>
      <ul className="space-y-1.5">
        {notices.map(({ text, traces, alike = [], actions = [] }) => (
          <li key={`${text} ${traces}`} className={inks[kind]}>
            <p>
              {traces && (
                <span className="text-muted-foreground">{traces}: </span>
              )}
              {text}
            </p>
            {alike.length > 0 && (
              <details className="text-muted-foreground">
                <summary className="w-fit cursor-pointer underline underline-offset-2">
                  {alike.length} more like this
                </summary>
                <ul className="max-h-32 overflow-y-auto pl-3">
                  {alike.map((other) => (
                    <li key={other.text}>
                      {other.traces && `${other.traces}: `}
                      {other.text}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {actions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {actions.map(({ label, onClick }) => (
                  <Button
                    key={label}
                    variant="outline"
                    size="sm"
                    onClick={onClick}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What the settings come to and how it was calculated: numbers that are not needed to set it. */
function DetailsButton({ details: { title, groups } }: { details: Details }) {
  const shown = groups.filter(
    ({ facts, texts = [] }) => facts.length > 0 || texts.length > 0
  )
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Simulation details"
            title="Simulation details"
            className="text-muted-foreground"
          >
            <Gauge />
          </Button>
        }
      />
      <PopoverContent
        align="end"
        className="max-h-[70vh] w-96 gap-3 overflow-y-auto"
      >
        <PopoverTitle>{title}</PopoverTitle>
        {shown.length === 0 && (
          <p className="text-muted-foreground">Nothing is calculated yet.</p>
        )}
        {shown.map(({ name, facts, texts = [] }, k) => (
          <section key={name ?? k} aria-label={name ?? "Settings"}>
            {name && (
              <h3 className="pb-0.5 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
                {name}
              </h3>
            )}
            <dl>
              {facts.map(([fact, value]) => (
                <div key={fact} className="flex gap-3 py-0.5">
                  <dt className="text-muted-foreground">{fact}</dt>
                  <dd className="ml-auto text-right tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {texts.map((text) => (
              <p key={text} className="pt-1 text-muted-foreground">
                {text}
              </p>
            ))}
          </section>
        ))}
      </PopoverContent>
    </Popover>
  )
}
