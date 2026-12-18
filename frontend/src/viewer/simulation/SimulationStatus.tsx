import { cn } from "cn"
import { ChevronDown, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

import { HelpHint, type Help } from "@/components/HelpHint"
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
  action: "text-destructive",
}

const order: NoticeKind[] = [
  "failed",
  "input",
  "outdated",
  "uncertain",
  "limit",
  "action",
  "note",
]

/**
 * Beside Run and Save: whether the simulation can be trusted. Its card has what there is to look at, what was
 * calculated, how the last run went and how accurate it is.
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
    ({ kind }) => kind === "failed" || kind === "input" || kind === "action"
  )
  const groups = details.groups.filter(({ facts }) => facts.length > 0)
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            aria-label={`Measurement: ${status.name}`}
            className="font-normal text-muted-foreground"
          >
            <span
              className={cn("size-2 shrink-0 rounded-full", dots[status.look])}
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
            <ChevronDown className="opacity-60" />
          </Button>
        }
      />
      <PopoverContent
        align="end"
        className="max-h-[70vh] w-96 gap-3 overflow-y-auto"
      >
        <PopoverTitle>{details.title}</PopoverTitle>
        {(notices.length > 0 || retry) && (
          <Group name="Status">
            {order.map((kind) => (
              <Notices
                key={kind}
                kind={kind}
                notices={notices.filter((notice) => notice.kind === kind)}
              />
            ))}
            {retry && (
              <Button variant="outline" className="self-start" onClick={retry}>
                Measure again
              </Button>
            )}
          </Group>
        )}
        {groups.map(({ name, facts, help = [] }) => (
          <Group
            key={name}
            name={name}
            help={
              help.length > 0
                ? { title: name, text: help.join(" ") }
                : undefined
            }
          >
            <dl>
              {facts.map(([fact, value]) => (
                <div key={fact} className="flex gap-3 py-0.5">
                  <dt className="text-muted-foreground">{fact}</dt>
                  <dd className="ml-auto text-right tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </Group>
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** One part of the card, with a name over it and what it means behind its i. */
function Group({
  name,
  help,
  children,
}: {
  name: string
  help?: Help
  children: ReactNode
}) {
  return (
    <section aria-label={name} className="flex flex-col gap-1.5">
      <h3 className="flex items-center gap-1 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
        {name}
        {help && <HelpHint {...help} />}
      </h3>
      {children}
    </section>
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
      <h4 className="text-2xs text-muted-foreground">{kindNames[kind]}</h4>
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
