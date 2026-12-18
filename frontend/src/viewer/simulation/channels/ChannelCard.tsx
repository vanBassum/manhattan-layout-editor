import { cn } from "cn"
import { Eye, EyeOff, Trash2, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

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
  /** What it shows, in a few words, for when it is folded: such as VIN. */
  label: string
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
  /** What fits by itself, when that is known. Then an offset can be set on that. */
  auto?: { perDivision: number; offset: number } | null
  isOpen: boolean
  isDark: boolean
  /** Null when nothing can be changed. */
  onRemove: (() => void) | null
  onLook: (update: Partial<Look>) => void
  /** Unfolds the channels. */
  onOpen: () => void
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

/**
 * One channel: what it looks at, and how that looks. The same for every analysis. Open it is four lines: the channel,
 * what it looks at, its scale and its offset. Folded it is only a label, such as CH1 VIN.
 */
export function ChannelCard({
  name,
  label,
  unit,
  look,
  subject,
  isWide = false,
  settings,
  problem,
  waiting,
  auto,
  isOpen,
  isDark,
  onRemove,
  onLook,
  onOpen,
}: Props) {
  const isOwnScale = look.perDivision !== null
  const color = colorOf(look.hue, isDark)
  if (!isOpen) {
    return (
      <button
        type="button"
        aria-label={`${name} ${label}`}
        title={problem ?? waiting ?? undefined}
        className={cn(
          "flex h-7 max-w-48 items-center gap-1.5 rounded-md border px-2 text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
          look.isHidden && "text-muted-foreground"
        )}
        onClick={onOpen}
      >
        <span
          className="size-2 shrink-0 rounded-full"
          style={
            look.isHidden
              ? { boxShadow: `inset 0 0 0 1.5px ${color}` }
              : { backgroundColor: color }
          }
        />
        <span className="font-semibold">{name}</span>
        <span className="truncate">{label}</span>
        {(problem || waiting) && (
          <TriangleAlert className="size-3.5 shrink-0 text-warning" />
        )}
      </button>
    )
  }
  return (
    <div
      role="group"
      aria-label={name}
      className={cn(
        "max-w-full space-y-1 rounded-md border border-t-2 px-1.5 py-1 text-xs",
        isWide ? "w-72" : "w-56"
      )}
      style={{ borderTopColor: color }}
    >
      <div className="flex items-center gap-0.5">
        <IconButton
          label={`${look.isHidden ? "Show" : "Hide"} ${name}`}
          size="icon-sm"
          className={cn(look.isHidden && "text-muted-foreground")}
          onClick={() => onLook({ isHidden: !look.isHidden })}
        >
          {look.isHidden ? <EyeOff /> : <Eye />}
        </IconButton>
        <span className="flex-1 font-semibold">{name}</span>
        {settings}
        <HueMenu
          label={`Colour of ${name}`}
          hue={look.hue}
          isDark={isDark}
          onChange={(hue) => onLook({ hue })}
        />
        <IconButton
          label={`Remove ${name}`}
          size="icon-sm"
          disabled={!onRemove}
          className="text-muted-foreground"
          onClick={() => onRemove?.()}
        >
          <Trash2 />
        </IconButton>
      </div>
      <div className="flex min-w-0 items-center gap-1">{subject}</div>
      {problem && <p className="px-1 text-destructive">{problem}</p>}
      {waiting && (
        <p role="status" className="px-1 text-xs text-warning">
          {waiting}
        </p>
      )}
      <Labelled text="Scale">
        <ValueField
          label={`Scale of ${name}`}
          value={isOwnScale ? exactQuantity(look.perDivision!, unit ?? "") : ""}
          unit="/div"
          placeholder={
            auto
              ? `Auto · ${quantity(auto.perDivision, unit ?? "")}/div`
              : "Auto"
          }
          isUnsaved={false}
          accepts={(text) => perDivisionOf(text, unit ?? "") !== undefined}
          onSet={(text) => {
            const perDivision = perDivisionOf(text, unit ?? "")!
            onLook(
              perDivision === null
                ? { perDivision }
                : {
                    perDivision,
                    // It stays where it is.
                    ...(!isOwnScale && auto && { offset: auto.offset }),
                  }
            )
          }}
          onClear={() => onLook({ perDivision: null })}
        />
      </Labelled>
      <Labelled text="Offset">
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
    </div>
  )
}

/**
 * The scale that is typed, per division, such as 500m, 2.5 or 10k, with or without its unit and /div. Null: Auto, also
 * when nothing is typed. Undefined: that is no scale.
 */
export function perDivisionOf(
  text: string,
  unit: string
): number | null | undefined {
  const bare = text.trim().replace(/\s*\/\s*div$/i, "")
  if (bare === "" || bare.toLowerCase() === "auto") {
    return null
  }
  const value = parseQuantity(bare, unit)
  return value !== null && Number.isFinite(value) && value > 0
    ? value
    : undefined
}

function Labelled({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 pl-1">
      <span className="w-10 shrink-0 text-muted-foreground">{text}</span>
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
      className="h-3.5 w-5 rounded"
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
        <Button variant="outline" size="sm" className="px-1.5">
          {swatch(hue)}
        </Button>
      }
    />
  )
}
