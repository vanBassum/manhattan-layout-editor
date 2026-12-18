import { SelectMenu } from "@/components/SelectMenu"
import {
  keyOf,
  quantities,
  quantitiesFor,
  withSubject,
  type AcChannel,
  type AcQuantity,
  type Reading,
} from "@/viewer/simulation/ac/ac"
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

interface Props {
  channels: AcChannel[]
  shown: ShownChannel[]
  readings: Reading[]
  /** The net that the signal comes in on. Null when that is not a net. */
  input: string | null
  /** The largest value of each channel, to offer scales that fit. */
  sizes: (number | null)[]
  isDark: boolean
  /** Null when nothing can be changed. */
  onChange: ((channels: AcChannel[]) => void) | null
  onLook: (key: string, update: Partial<Look>) => void
}

const none = "none"

/** The channels over the frequency: each is a reading or a ratio of two, and a quantity of that. */
export function AcChannels({
  channels,
  shown,
  readings,
  input,
  sizes,
  isDark,
  onChange,
  onLook,
}: Props) {
  const units = unitsWithAxis(shown)
  const next = nextChannel(channels, readings, input)
  const changeAt = (index: number, next: AcChannel[]) =>
    onChange?.(channels.flatMap((c, k) => (k === index ? next : [c])))

  return (
    <ChannelsPanel
      count={channels.length}
      onAdd={next && onChange && (() => onChange([...channels, next]))}
      card={(k, isOpen, onOpen) => {
        const channel = channels[k]
        const { reading, reference } = channel
        const { key, unit, look } = shown[k]
        const name = `CH${k + 1}`
        const choose = onChange && ((next: AcChannel) => changeAt(k, [next]))
        const missing = [reading, reference].find(
          (subject) =>
            subject != null && !readings.some(({ name }) => name === subject)
        )
        return (
          <ChannelCard
            key={k}
            name={name}
            unit={unit}
            look={look}
            size={sizes[k]}
            label={`${quantities[channel.quantity]} ${reading}${reference ? `/${reference}` : ""}`}
            isOpen={isOpen}
            onOpen={onOpen}
            isDark={isDark}
            problem={
              missing == null ? undefined : `${missing} is not in the circuit.`
            }
            waiting={isWaiting(shown[k], units) ? waitingText(units) : null}
            isWide
            subject={
              <>
                <div className="min-w-0 flex-1">
                  <SelectMenu<AcQuantity>
                    label={`Quantity of ${name}`}
                    value={channel.quantity}
                    options={quantitiesFor(channel, readings).map(
                      (quantity) => ({
                        value: quantity,
                        name: quantities[quantity],
                      })
                    )}
                    onChange={
                      choose && ((quantity) => choose({ ...channel, quantity }))
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <SelectMenu
                    label={`Reading of ${name}`}
                    value={reading}
                    options={readingOptions(readings)}
                    onChange={
                      choose &&
                      ((reading) =>
                        choose(withSubject(channel, { reading }, readings)))
                    }
                  />
                </div>
                <span className="text-muted-foreground">/</span>
                <div className="min-w-0 flex-1">
                  <SelectMenu
                    label={`Reference of ${name}`}
                    value={reference ?? none}
                    fallback={reference ?? "None"}
                    options={[
                      { value: none, name: "None" },
                      ...readingOptions(readings),
                    ]}
                    onChange={
                      choose &&
                      ((next) =>
                        choose(
                          withSubject(
                            channel,
                            { reference: next === none ? null : next },
                            readings
                          )
                        ))
                    }
                  />
                </div>
              </>
            }
            onRemove={onChange && (() => changeAt(k, []))}
            onLook={(update) => onLook(key, update)}
          />
        )
      }}
    />
  )
}

/** Another quantity of the last channel that nobody looks at yet, or else the first net that is not the input. */
function nextChannel(
  channels: AcChannel[],
  readings: Reading[],
  input: string | null
): AcChannel | undefined {
  const last = channels.at(-1)
  const net =
    readings.find(({ group, name }) => group === "nets" && name !== input) ??
    readings[0]
  const choices: AcChannel[] = [
    ...(last
      ? quantitiesFor(last, readings).map((quantity) => ({ ...last, quantity }))
      : []),
    ...(net
      ? [
          {
            reading: net.name,
            reference: input,
            quantity: input ? ("gain" as const) : ("magnitude" as const),
          },
        ]
      : []),
  ]
  const used = new Set(channels.map(keyOf))
  return choices.find((channel) => !used.has(keyOf(channel)))
}
