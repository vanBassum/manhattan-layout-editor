import { cn } from "cn"
import { ChevronDown } from "lucide-react"
import type { ComponentProps } from "react"

import { SelectMenu } from "@/components/SelectMenu"
import { Button } from "@/components/ui/button"
import {
  isWaiting,
  unitsWithAxis,
  waitingText,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import {
  ChannelCard,
  readingOptions,
} from "@/viewer/simulation/channels/ChannelCard"
import { ChannelsPanel } from "@/viewer/simulation/channels/ChannelsPanel"
import type { Look } from "@/viewer/simulation/channels/looks"
import {
  isCollector,
  type SweepChannel,
  type SweepSetup,
} from "@/viewer/simulation/sweep/sweep"

interface Props {
  channels: SweepChannel[]
  shown: ShownChannel[]
  readings: SweepSetup["readings"]
  /** The largest value of each channel, to offer scales that fit. */
  isDark: boolean
  /** On an oscilloscope: what fits by itself, for each channel. Then there is a coupling too. */
  autos?: ({ perDivision: number; offset: number } | null)[]
  /** Null when nothing can be changed. */
  onChange: ((channels: SweepChannel[]) => void) | null
  onLook: (key: string, update: Partial<Look>) => void
  /** Before the channels, such as what is along x. */
  lead?: ComponentProps<typeof ChannelsPanel>["lead"]
}

const channelOf = (reading: string): SweepChannel => ({
  reading,
  isAbsolute: isCollector(reading),
})

const couplings = {
  dc: "DC",
  ac: "AC",
  absolute: "|x|",
}

/** The channels of a sweep: each is one reading. */
export function SweepChannels({
  channels,
  shown,
  readings,
  isDark,
  autos,
  onChange,
  onLook,
  lead,
}: Props) {
  const units = unitsWithAxis(shown)
  const isUsed = (name: string) =>
    channels.some(({ reading }) => reading === name)
  const free = readings.find(({ name }) => !isUsed(name))
  const changeAt = (index: number, next: SweepChannel[]) =>
    onChange?.(channels.flatMap((c, k) => (k === index ? next : [c])))

  return (
    <ChannelsPanel
      count={channels.length}
      lead={lead}
      onAdd={
        free &&
        onChange &&
        (() => onChange([...channels, channelOf(free.name)]))
      }
      card={(k, isOpen, onOpen) => {
        const channel = channels[k]
        const { reading, isAbsolute } = channel
        const { key, unit, look } = shown[k]
        const name = `CH${k + 1}`
        return (
          <ChannelCard
            key={key}
            name={name}
            unit={unit}
            look={look}
            auto={autos?.[k]}
            label={reading}
            isOpen={isOpen}
            onOpen={onOpen}
            isDark={isDark}
            problem={
              unit === undefined
                ? `${reading} is not in the circuit.`
                : undefined
            }
            waiting={isWaiting(shown[k], units) ? waitingText(units) : null}
            subject={
              <SelectMenu
                label={`Reading of ${name}`}
                value={reading}
                options={readingOptions(
                  readings.filter(
                    ({ name }) => name === reading || !isUsed(name)
                  )
                )}
                onChange={
                  onChange && ((next) => changeAt(k, [channelOf(next)]))
                }
              />
            }
            settings={
              autos ? (
                <SelectMenu
                  label={`Coupling of ${name}`}
                  value={isAbsolute ? "absolute" : look.isAc ? "ac" : "dc"}
                  options={Object.entries(couplings).map(([value, name]) => ({
                    value,
                    name,
                  }))}
                  trigger={
                    <Button
                      variant="outline"
                      title="DC: all of it. AC: without its mean. |x|: without its sign."
                      className="px-1.5"
                    >
                      {
                        couplings[
                          isAbsolute ? "absolute" : look.isAc ? "ac" : "dc"
                        ]
                      }
                      <ChevronDown className="text-muted-foreground" />
                    </Button>
                  }
                  onChange={(next) => {
                    onLook(key, { isAc: next === "ac" })
                    // Without its sign it is another channel of the design. The others are only another way to look.
                    if ((next === "absolute") !== isAbsolute) {
                      changeAt(k, [{ ...channel, isAbsolute: !isAbsolute }])
                    }
                  }}
                />
              ) : (
                <Button
                  variant="outline"
                  aria-label={`Absolute value of ${name}`}
                  aria-pressed={isAbsolute}
                  title="Without its sign"
                  disabled={!onChange}
                  className={cn(
                    "px-2",
                    isAbsolute && "border-primary text-primary"
                  )}
                  onClick={() =>
                    changeAt(k, [{ ...channel, isAbsolute: !isAbsolute }])
                  }
                >
                  |x|
                </Button>
              )
            }
            onRemove={onChange && (() => changeAt(k, []))}
            onLook={(update) => onLook(key, update)}
          />
        )
      }}
    />
  )
}
