import { useMutation } from "@tanstack/react-query"
import { useState, type SubmitEvent } from "react"
import { useParams } from "react-router"

import { useApi } from "@/api/ApiContext"
import {
  parseNumber,
  parseQuantity,
  exactQuantity,
} from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { reviewChanges, type ProjectDraft } from "@/drafts/useDraft"
import type { CircuitEdit } from "@/viewer/edits"
import {
  isPeak,
  kinds,
  type LimitKind,
  type LimitSet,
  type LimitsView,
  type PartLimits,
} from "@/viewer/simulation/limits/limits"

/** Limits that are there, or new ones to begin for a part. */
export type OpenedLimits = { name: string } | { part: string }

interface Props {
  opened: OpenedLimits
  limits: LimitsView
  draft: ProjectDraft | null
  onClose: () => void
}

/** What is typed, before it is known whether it can be used. */
interface Fields {
  name: string
  value: string
  manufacturer: string
  packages: string
  source: string
  url: string
  max: Partial<Record<LimitKind, string>>
  condition: Partial<Record<LimitKind, string>>
  page: Partial<Record<LimitKind, string>>
  /** Of a peak: how long, and how much of the time in percent. */
  pulse: Partial<Record<LimitKind, string>>
  dutyCycle: Partial<Record<LimitKind, string>>
  celsius: string
  of: "ambient" | "case" | null
  zeroAt: string
}

type TextField = {
  [K in keyof Fields]: Fields[K] extends string ? K : never
}[keyof Fields]
type KindField = "max" | "condition" | "page" | "pulse" | "dutyCycle"

/** The limits of a kind of part, as its datasheet has them, to see and to replace. */
export function LimitsDialog({ opened, limits, draft, onClose }: Props) {
  const existing =
    "name" in opened
      ? limits.sets.find(({ name }) => name === opened.name)
      : undefined
  const part =
    "part" in opened
      ? limits.parts.find(({ reference }) => reference === opened.part)
      : undefined
  const [fields, setFields] = useState(() =>
    existing ? fieldsOf(existing.name, existing.set) : emptyFor(part)
  )
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        existing
          ? limits.parts
              .filter((other) => other.chosen === existing.name)
              .map(({ reference }) => reference)
          : part && !isKnownByValue(part)
            ? [part.reference]
            : []
      )
  )
  // A resistor and a transistor both have a power, and still not the same limits.
  const like =
    part ??
    limits.parts.find(({ set }) => set !== null && set === existing?.name)
  const fitting = limits.parts.filter(({ kinds }) =>
    like
      ? kinds.join() === like.kinds.join()
      : existing?.set.limits.every(({ kind }) => kinds.includes(kind))
  )
  const shown = [
    ...new Set([
      ...fitting.flatMap(({ kinds }) => kinds),
      ...(existing?.set.limits.map(({ kind }) => kind) ?? []),
    ]),
  ]

  const api = useApi()
  const id = useParams().projectId!
  const { version } = limits

  // What cannot be used stays here, to be corrected.
  const setting = useMutation({
    mutationFn: async (edits: CircuitEdit[]) => {
      const changes = edits.map((edit) => ({ edit, madeOn: version }))
      const reviewed = await reviewChanges(api, id, version, changes)
      const problem = reviewed.find((review) => review.problem)?.problem
      if (problem) {
        throw new Error(problem)
      }
      edits.forEach((edit) => draft?.set(version, edit))
      onClose()
    },
  })

  function submit(event: SubmitEvent) {
    event.preventDefault()
    const name = fields.name.trim()
    setting.mutate([
      { type: "set_limits", name, set: setOf(fields, shown) },
      ...fitting.flatMap(({ reference, chosen: now }): CircuitEdit[] => {
        const isChosen = chosen.has(reference)
        return isChosen === (now === name)
          ? []
          : [
              {
                type: "use_limits",
                references: [reference],
                limits: isChosen ? name : null,
              },
            ]
      }),
    ])
  }

  const text = (field: TextField, label: string, example?: string) => (
    <label className="block">
      <span className="block pb-0.5 text-xs text-muted-foreground">
        {label}
      </span>
      <Input
        placeholder={example}
        value={fields[field]}
        onChange={({ target }) =>
          setFields((all) => ({ ...all, [field]: target.value }))
        }
      />
    </label>
  )
  const ofKind = (
    field: KindField,
    kind: LimitKind,
    label: string,
    example?: string
  ) => (
    <Input
      aria-label={`${label} of ${kinds[kind].name}`}
      placeholder={example}
      value={fields[field][kind] ?? ""}
      onChange={({ target }) =>
        setFields((all) => ({
          ...all,
          [field]: { ...all[field], [kind]: target.value },
        }))
      }
    />
  )
  const problem = problemIn(fields, shown)
  const peaks = shown.filter((kind) => isPeak(kind) && fields.max[kind]?.trim())

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {existing ? `Limits ${existing.name}` : "New limits"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3 text-[13px]">
          <div className="grid grid-cols-2 gap-2">
            {!existing && text("name", "Name", "Metal film 0.25 W")}
            {text("manufacturer", "Manufacturer")}
            {text("value", "For all parts with this value")}
            {text("packages", "Packages", "TO-126, TO-220")}
            {text("source", "Datasheet", "With its revision")}
            {text("url", "Link to the datasheet", "https://…")}
          </div>
          <p className="text-xs text-muted-foreground">
            With a value, parts in one of the packages get these limits by
            themselves. Copy only what the datasheet says. A peak only counts
            for the pulses that it is given for.
          </p>
          <table className="w-full">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="*:pb-0.5 *:font-normal">
                <th />
                <th>At most</th>
                <th>Condition</th>
                <th>Page</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((kind) => (
                <tr key={kind} className="*:py-0.5 *:pr-1.5 *:last:pr-0">
                  <th className="w-36 text-left font-normal">
                    {kinds[kind].name}{" "}
                    <span className="text-muted-foreground">
                      {kinds[kind].symbol}
                    </span>
                  </th>
                  <td className="w-24">
                    {ofKind(
                      "max",
                      kind,
                      `Max in ${kinds[kind].unit}`,
                      `Max in ${kinds[kind].unit}`
                    )}
                  </td>
                  <td>{ofKind("condition", kind, "Condition")}</td>
                  <td className="w-16">{ofKind("page", kind, "Page")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {fields.max.power?.trim() && (
            <div className="grid grid-cols-3 items-end gap-2">
              <div>
                <span className="block pb-0.5 text-xs text-muted-foreground">
                  Temperature of
                </span>
                <SelectMenu
                  label="Temperature of"
                  value={fields.of}
                  fallback="Of air or case?"
                  options={[
                    { value: "ambient", name: "Air (TA)" },
                    { value: "case", name: "Case (TC)" },
                  ]}
                  onChange={(of) => setFields((all) => ({ ...all, of }))}
                />
              </div>
              {text("celsius", "Power up to, in °C")}
              {text("zeroAt", "No power left at, in °C", "Tj max")}
            </div>
          )}
          {peaks.length > 0 && (
            <table className="w-full">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="*:pb-0.5 *:font-normal">
                  <th />
                  <th>Pulse of at most, in s</th>
                  <th>Duty cycle of at most, in %</th>
                </tr>
              </thead>
              <tbody>
                {peaks.map((kind) => (
                  <tr key={kind} className="*:py-0.5 *:pr-1.5 *:last:pr-0">
                    <th className="w-36 text-left font-normal">
                      {kinds[kind].symbol} for
                    </th>
                    <td>{ofKind("pulse", kind, "Pulse", "Not given")}</td>
                    <td>
                      {ofKind("dutyCycle", kind, "Duty cycle", "Not given")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <fieldset>
            <legend className="pb-1 font-medium">Chosen for</legend>
            <div className="flex max-h-28 flex-wrap gap-x-3 gap-y-1 overflow-y-auto">
              {fitting.map(({ reference, value, set }) => (
                <label key={reference} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={chosen.has(reference)}
                    onChange={({ target }) =>
                      setChosen((all) => {
                        const next = new Set(all)
                        if (target.checked) {
                          next.add(reference)
                        } else {
                          next.delete(reference)
                        }
                        return next
                      })
                    }
                  />
                  {reference}
                  <span className="text-muted-foreground">
                    {value}
                    {existing &&
                      set === existing.name &&
                      !chosen.has(reference) &&
                      ", by its value"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {setting.error && (
            <p role="alert" className="text-destructive">
              {setting.error.message}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            {existing && (
              <Button
                variant="destructive"
                className="mr-auto"
                disabled={!draft}
                onClick={() =>
                  setting.mutate([
                    { type: "set_limits", name: existing.name, set: null },
                  ])
                }
              >
                Remove
              </Button>
            )}
            <p className="min-w-0 flex-1 text-right text-xs text-muted-foreground">
              {problem}
            </p>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!draft || problem !== null || setting.isPending}
            >
              Set
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The value of a transistor or diode is its type. That of a resistor says nothing about what it can take. */
const isKnownByValue = ({ kinds }: PartLimits) =>
  kinds.includes("collectorCurrent") || kinds.includes("forwardCurrent")

/** The package is left to whoever has the datasheet: the one on the board can be the wrong one. */
function emptyFor(part: PartLimits | undefined): Fields {
  const type = part && isKnownByValue(part) ? part.value : ""
  return {
    name: type,
    value: type,
    manufacturer: "",
    packages: "",
    source: "",
    url: "",
    max: {},
    condition: {},
    page: {},
    pulse: {},
    dutyCycle: {},
    celsius: "",
    of: null,
    zeroAt: "",
  }
}

function fieldsOf(name: string, set: LimitSet): Fields {
  const byKind = (textOf: (limit: LimitSet["limits"][number]) => string) =>
    Object.fromEntries(set.limits.map((limit) => [limit.kind, textOf(limit)]))
  const at = set.limits.find(({ kind }) => kind === "power")?.at
  return {
    name,
    value: set.value ?? "",
    manufacturer: set.manufacturer ?? "",
    packages: set.packages?.join(", ") ?? "",
    source: set.source,
    url: set.url ?? "",
    max: byKind(({ kind, max }) => exactQuantity(max, kinds[kind].unit)),
    condition: byKind(({ condition }) => condition ?? ""),
    page: byKind(({ page }) => (page ? `${page}` : "")),
    pulse: byKind(({ pulse }) =>
      pulse?.seconds != null ? exactQuantity(pulse.seconds, "s") : ""
    ),
    dutyCycle: byKind(({ pulse }) =>
      pulse?.dutyCycle != null ? `${pulse.dutyCycle}` : ""
    ),
    celsius: at ? `${at.celsius}` : "",
    of: at?.of ?? null,
    zeroAt: at?.zeroAt != null ? `${at.zeroAt}` : "",
  }
}

const parsePercent = (text: string) => parseNumber(text.replace(/%\s*$/, ""))

/** What is not a number, or is missing. What the limits mean is judged by the backend. */
function problemIn(fields: Fields, shown: LimitKind[]): string | null {
  const { max, page, of, celsius, zeroAt } = fields
  for (const kind of shown) {
    const text = max[kind]?.trim()
    if (text && parseQuantity(text, kinds[kind].unit) === null) {
      return `${kinds[kind].name} is no number.`
    }
    const onPage = page[kind]?.trim()
    if (onPage && !/^[1-9]\d{0,4}$/.test(onPage)) {
      return `The page of ${kinds[kind].name} is no number.`
    }
    if (isPeak(kind) && text) {
      const [long, part] = [fields.pulse[kind], fields.dutyCycle[kind]]
      if (long?.trim() && parseQuantity(long, "s") === null) {
        return `The pulse of ${kinds[kind].symbol} is no number.`
      }
      if (part?.trim() && parsePercent(part) === null) {
        return `The duty cycle of ${kinds[kind].symbol} is no number.`
      }
    }
  }
  if (max.power?.trim()) {
    if (of === null || parseNumber(celsius) === null) {
      return "Say for which temperature the power is, and of what."
    }
    if (zeroAt.trim() && parseNumber(zeroAt) === null) {
      return "Where no power is left is no number."
    }
  }
  return null
}

/** Only of what has no problem. */
function setOf(fields: Fields, shown: LimitKind[]): LimitSet {
  const { max, condition, page, of, celsius, zeroAt } = fields
  return {
    value: fields.value.trim() || null,
    manufacturer: fields.manufacturer.trim() || null,
    packages: fields.packages
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
    source: fields.source.trim(),
    url: fields.url.trim() || null,
    limits: shown.flatMap((kind) => {
      const value = parseQuantity(max[kind] ?? "", kinds[kind].unit)
      return value === null
        ? []
        : [
            {
              kind,
              max: value,
              at:
                kind === "power"
                  ? {
                      celsius: parseNumber(celsius)!,
                      of: of!,
                      zeroAt: parseNumber(zeroAt),
                    }
                  : null,
              pulse: pulseOf(fields, kind),
              condition: condition[kind]?.trim() || null,
              page: page[kind]?.trim() ? Number(page[kind]) : null,
            },
          ]
    }),
  }
}

/** Null for what is no peak, and when nothing is known about its pulse. */
function pulseOf({ pulse, dutyCycle }: Fields, kind: LimitKind) {
  const seconds = parseQuantity(pulse[kind] ?? "", "s")
  const part = parsePercent(dutyCycle[kind] ?? "")
  return isPeak(kind) && (seconds !== null || part !== null)
    ? { seconds, dutyCycle: part }
    : null
}
