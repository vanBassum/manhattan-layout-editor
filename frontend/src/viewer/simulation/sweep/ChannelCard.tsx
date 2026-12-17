import { cn } from "cn"
import { Eye, EyeOff, Trash2 } from "lucide-react"
import type { ReactNode } from "react"

import { stepOf } from "@/chart/layout"
import { colorOf, hues } from "@/chart/palette"
import { IconButton } from "@/components/IconButton"
import { quantity } from "@/components/quantity"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { NumberField } from "@/viewer/simulation/NumberField"
import { SelectMenu } from "@/viewer/simulation/SelectMenu"
import type { Look } from "@/viewer/simulation/sweep/looks"
import {
  isCollector,
  type SweepChannel,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"

type Reading = SweepSetup["readings"][number]

interface Props {
  name: string
  channel: SweepChannel
  look: Look
  /** Those it can have. */
  readings: Reading[]
  /** Its largest value, when that is known. */
  size: number | null
  /** Whether its axis is on the left. */
  isFirst: boolean
  isOpen: boolean
  isLog: boolean
  isDark: boolean
  /** With null the channel goes. Null when nothing can be changed. */
  onChange: ((channel: SweepChannel | null) => void) | null
  onLook: (update: Partial<Look>) => void
  onFirst: () => void
}

const groups: Record<Reading["group"], string> = {
  sources: "Sources",
  transistors: "Transistors",
  diodes: "Diodes",
  nets: "Nets",
  resistors: "Resistors",
  capacitors: "Capacitors",
  currentSources: "Current sources",
}

export function ChannelCard({
  name,
  channel,
  look,
  readings,
  size,
  isFirst,
  isOpen,
  isLog,
  isDark,
  onChange,
  onLook,
  onFirst,
}: Props) {
  const { reading, isAbsolute } = channel
  const unit = readings.find((r) => r.name === reading)?.unit
  const isOwnScale = look.perDivision !== null && !isLog
  return (
    <div
      role="group"
      aria-label={name}
      className="w-80 rounded-lg border border-t-[3px] p-2 text-[13px]"
      style={{ borderTopColor: colorOf(look.hue, isDark) }}
    >
      <div className="flex items-center gap-1">
        <IconButton
          label={`${look.isHidden ? "Show" : "Hide"} ${name}`}
          className={cn(look.isHidden && "text-muted-foreground")}
          onClick={() => onLook({ isHidden: !look.isHidden })}
        >
          {look.isHidden ? <EyeOff /> : <Eye />}
        </IconButton>
        <Button
          variant="ghost"
          size="sm"
          title="Put its axis on the left"
          aria-pressed={isFirst}
          className={cn("px-1 font-semibold", isFirst && "text-primary")}
          onClick={onFirst}
        >
          {name}
        </Button>
        <div className="min-w-0 flex-1">
          <SelectMenu
            label={`Reading of ${name}`}
            value={reading}
            options={readings.map(({ name, group }) => ({
              value: name,
              name,
              group: groups[group],
            }))}
            onChange={
              onChange &&
              ((next) =>
                onChange({ reading: next, isAbsolute: isCollector(next) }))
            }
          />
        </div>
        <IconButton
          label={`Remove ${name}`}
          disabled={!onChange}
          className="text-muted-foreground"
          onClick={() => onChange?.(null)}
        >
          <Trash2 />
        </IconButton>
      </div>
      {unit === undefined && (
        <p className="px-1 pt-1 text-destructive">
          {reading} is not in the circuit.
        </p>
      )}
      {isOpen && (
        <div className="grid grid-cols-[1fr_1fr_auto_auto] items-end gap-2 pt-2">
          <Labelled text="Scale">
            <SelectMenu
              label={`Scale of ${name}`}
              value={isOwnScale ? `${look.perDivision}` : "auto"}
              options={[
                { value: "auto", name: "Auto" },
                ...stepsFor(size, look.perDivision).map((step) => ({
                  value: `${step}`,
                  name: `${quantity(step, unit ?? "")}/div`,
                })),
              ]}
              onChange={
                isLog
                  ? null
                  : (next) =>
                      onLook({
                        perDivision: next === "auto" ? null : Number(next),
                      })
              }
            />
          </Labelled>
          <Labelled text={`Offset${unit ? ` (${unit})` : ""}`}>
            <NumberField
              label={`Offset of ${name}`}
              value={look.offset}
              unit=""
              isUnsaved={false}
              onSet={isOwnScale ? (offset) => onLook({ offset }) : null}
            />
          </Labelled>
          <Button
            variant="outline"
            aria-label={`Absolute value of ${name}`}
            aria-pressed={isAbsolute}
            title="Without its sign"
            disabled={!onChange}
            className={cn("px-2", isAbsolute && "border-primary text-primary")}
            onClick={() => onChange?.({ ...channel, isAbsolute: !isAbsolute })}
          >
            |x|
          </Button>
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

function Labelled({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="pb-0.5 text-[11px] text-muted-foreground">{text}</p>
      {children}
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
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" aria-label={label} className="px-1.5">
            {swatch(hue)}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuRadioGroup
          value={hue}
          onValueChange={(next: number) => onChange(next)}
        >
          {hues.map(({ name }, k) => (
            <DropdownMenuRadioItem key={name} value={k} closeOnClick>
              {swatch(k)}
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
