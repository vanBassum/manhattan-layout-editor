import { SelectMenu } from "@/components/SelectMenu"
import {
  ChannelCard,
  readingOptions,
} from "@/viewer/simulation/channels/ChannelCard"
import {
  isWaiting,
  unitsWithAxis,
  waitingText,
  type ShownChannel,
} from "@/viewer/simulation/channels/channelChart"
import { ChannelsPanel } from "@/viewer/simulation/channels/ChannelsPanel"
import type { Look } from "@/viewer/simulation/channels/looks"
import type { SweepChannel, SweepSetup } from "@/viewer/simulation/sweep/sweep"

interface Props {
  /** Those of the graph over the time: it is the same measurement. */
  channels: SweepChannel[]
  shown: ShownChannel[]
  readings: SweepSetup["readings"]
  sizes: (number | null)[]
  isDark: boolean
  onChange: ((channels: SweepChannel[]) => void) | null
  onLook: (key: string, update: Partial<Look>) => void
}

/** The channels of a spectrum. A power has none, as it is no signal. */
export function SpectrumChannels({
  channels,
  shown,
  readings,
  sizes,
  isDark,
  onChange,
  onLook,
}: Props) {
  const units = unitsWithAxis(shown)
  const free = readings.filter(
    ({ name, unit }) =>
      (unit === "V" || unit === "A") &&
      !channels.some(({ reading }) => reading === name)
  )
  return (
    <ChannelsPanel
      count={channels.length}
      onAdd={
        free.length > 0 && onChange
          ? () =>
              onChange([
                ...channels,
                { reading: free[0].name, isAbsolute: false },
              ])
          : undefined
      }
      card={(k, isOpen, onOpen) => {
        const { reading } = channels[k]
        const own = readings.find(({ name }) => name === reading)
        const { unit, look } = shown[k]
        const name = `CH${k + 1}`
        return (
          <ChannelCard
            key={reading}
            name={name}
            unit={unit}
            look={look}
            size={sizes[k]}
            label={reading}
            isOpen={isOpen}
            onOpen={onOpen}
            isDark={isDark}
            problem={own ? undefined : `${reading} is not in the circuit.`}
            waiting={
              own && unit === undefined
                ? "Only a voltage or a current has a spectrum. This one shows in Graph."
                : isWaiting(shown[k], units)
                  ? waitingText(units)
                  : null
            }
            subject={
              <SelectMenu
                label={`Reading of ${name}`}
                value={reading}
                options={readingOptions(own ? [own, ...free] : free)}
                onChange={
                  onChange &&
                  ((next) =>
                    onChange(
                      channels.map((channel, at) =>
                        at === k
                          ? { reading: next, isAbsolute: false }
                          : channel
                      )
                    ))
                }
              />
            }
            onRemove={
              onChange && (() => onChange(channels.filter((_, at) => at !== k)))
            }
            onLook={(update) => onLook(reading, update)}
          />
        )
      }}
    />
  )
}
