import { cn } from "cn"
import { Eye, EyeOff, Trash2 } from "lucide-react"
import type { ReactNode } from "react"

import { stepOf } from "@/chart/layout"
import { colorOf, hues } from "@/chart/palette"
import { IconButton } from "@/components/IconButton"
import { ValueField } from "@/components/ValueField"
import { exactQuantity, parseQuantity, quantity } from "@/components/quantity"
import { Button } from "@/components/ui/button"
import { SelectMenu } from "@/components/SelectMenu"
import type { Schemas } from "@/api/client"
import type { Look } from "@/viewer/simulation/channels/looks"

type Reading = Schemas["AvailableReading"]

interface Props {
  name: string
  unit: string | undefined
  look: Look
  /** What it looks at, to choose: one menu or more, beside each other. */
  subject: ReactNode
  /** With more menus than one it needs more room. */
  isWide?: boolean
  /** More to set, beside the scale. */
  settings?: ReactNode
  /** What is wrong with it. */
  problem?: string
  /** Why it is not in the chart now, though nobody hid it. */
  waiting: string | null
  /** Its largest value, when that is known. */
  size: number | null
  /** What fits by itself, when that is known. Then an offset can be set on that. */
  auto?: { perDivision: number; offset: number } | null
  isOpen: boolean
  isDark: boolean
  /** Null when nothing can be changed. */
  onRemove: (() => void) | null
  onLook: (update: Partial<Look>) => void
}

/** Readings as a list to choose from. */
export const readingOptions = (readings: Reading[]) =>
  readings.map(({ name, group }) => ({
    value: name,
    name,
    group: groups[group],
  }))

const groups: Record<Reading["group"], string> = {
  sources: "Sources",
  transistors: "Transistors",
  diodes: "Diodes",
  nets: "Nets",
  resistors: "Resistors",
  capacitors: "Capacitors",
  inductors: "Inductors",
  currentSources: "Current sources",
}

/** One channel: what it looks at, and how that looks. The same for every analysis. */
export function ChannelCard({
  name,
  unit,
  look,
  subject,
  isWide = false,
  settings,
  problem,
  waiting,
  size,
  auto,
  isOpen,
  isDark,
  onRemove,
  onLook,
}: Props) {
  const isOwnScale = look.perDivision !== null
  return (
    <div
      role="group"
      aria-label={name}
      className={cn(
        "max-w-full rounded-md border border-t-2 px-1.5 py-1 text-xs",
        isWide ? "w-[28rem]" : "w-[25rem]"
      )}
      style={{ borderTopColor: colorOf(look.hue, isDark) }}
    >
      <div className="flex items-center gap-0.5">
        <IconButton
          label={`${look.isHidden ? "Show" : "Hide"} ${name}`}
          className={cn(look.isHidden && "text-muted-foreground")}
          onClick={() => onLook({ isHidden: !look.isHidden })}
        >
          {look.isHidden ? <EyeOff /> : <Eye />}
        </IconButton>
        <span className="pr-1 font-semibold">{name}</span>
        <div className="flex min-w-0 flex-1 items-center gap-1">{subject}</div>
        <IconButton
          label={`Remove ${name}`}
          disabled={!onRemove}
          className="text-muted-foreground"
          onClick={() => onRemove?.()}
        >
          <Trash2 />
        </IconButton>
      </div>
      {problem && <p className="px-1 pt-1 text-destructive">{problem}</p>}
      {waiting && (
        <p role="status" className="px-1 pt-1 text-xs text-warning">
          {waiting}
        </p>
      )}
      {isOpen && (
        <div className="flex items-center gap-1.5 pt-1 pl-1.5">
          <Labelled text="Scale">
            <SelectMenu
              label={`Scale of ${name}`}
              value={isOwnScale ? `${look.perDivision}` : "auto"}
              options={[
                {
                  value: "auto",
                  name: auto
                    ? `Auto · ${quantity(auto.perDivision, unit ?? "")}`
                    : "Auto",
                },
                ...stepsFor(size, look.perDivision).map((step) => ({
                  value: `${step}`,
                  name: `${quantity(step, unit ?? "")}/div`,
                })),
              ]}
              onChange={(next) =>
                onLook(
                  next === "auto"
                    ? { perDivision: null }
                    : {
                        perDivision: Number(next),
                        // It stays where it is.
                        ...(!isOwnScale && auto && { offset: auto.offset }),
                      }
                )
              }
            />
          </Labelled>
          <Labelled text="Offset" isNarrow>
            <ValueField
              label={`Offset of ${name}`}
              value={exactQuantity(
                isOwnScale ? look.offset : (auto?.offset ?? look.offset),
                unit ?? ""
              )}
              isUnsaved={false}
              accepts={(text) => parseQuantity(text, unit ?? "") !== null}
              onSet={
                isOwnScale || auto
                  ? (text) =>
                      onLook({
                        perDivision: look.perDivision ?? auto!.perDivision,
                        offset: parseQuantity(text, unit ?? "")!,
                      })
                  : null
              }
            />
          </Labelled>
          {settings}
          <HueMenu
            label={`Colour of ${name}`}
            hue={look.hue}
            isDark={isDark}
            onChange={(hue) => onLook({ hue })}
          />
        </div>
      )}
    </div>
  )
}

/** From a scale on which it is twice too large, to one on which it is hard to see. */
function stepsFor(size: number | null, current: number | null): number[] {
  const steps = new Set(current === null ? [] : [current])
  if (size) {
    let step = stepOf(size / 16)
    while (step <= size * 2) {
      steps.add(step)
      step = stepOf(step * 1.5)
    }
  }
  return [...steps].sort((a, b) => a - b)
}

function Labelled({
  text,
  isNarrow = false,
  children,
}: {
  text: string
  isNarrow?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        isNarrow ? "flex-1" : "flex-[1.5]"
      )}
    >
      <span className="text-muted-foreground">{text}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function HueMenu({
  label,
  hue,
  isDark,
  onChange,
}: {
  label: string
  hue: number
  isDark: boolean
  onChange: (hue: number) => void
}) {
  const swatch = (k: number) => (
    <span
      className="h-4 w-6 rounded"
      style={{ backgroundColor: colorOf(k, isDark) }}
    />
  )
  return (
    <SelectMenu
      label={label}
      value={`${hue}`}
      options={hues.map(({ name }, k) => ({
        value: `${k}`,
        name,
        icon: swatch(k),
      }))}
      onChange={(next) => onChange(Number(next))}
      align="end"
      trigger={
        <Button variant="outline" className="px-1.5">
          {swatch(hue)}
        </Button>
      }
    />
  )
}
