import type { Schemas } from "@/api/client"
import { withPhase } from "@/viewer/simulation/readings"

export type AcData = Schemas["AcData"]
export type AcChannel = Schemas["AcChannelData"]
export type AcResult = Schemas["AcResult"]
export type AcQuantity = AcChannel["quantity"]
export type Reading = Schemas["AvailableReading"]

export const quantities: Record<AcQuantity, string> = {
  gain: "Gain",
  magnitude: "Magnitude",
  phase: "Phase",
  unwrappedPhase: "Phase, unwrapped",
  groupDelay: "Group delay",
}

const ratioOf = ({ reading, reference }: AcChannel) =>
  reference ? `${reading} / ${reference}` : reading

/** What it looks at. Two channels that look at the same look the same. */
export const keyOf = (channel: AcChannel) =>
  `${ratioOf(channel)} ${channel.quantity}`

/** A channel as people read it, such as "Gain VOUT / VIN". */
export const titleOf = (channel: AcChannel) =>
  `${quantities[channel.quantity]} ${ratioOf(channel)}`

const unitOfReading = (name: string, readings: Reading[]) =>
  readings.find((reading) => reading.name === name)?.unit

/** Undefined when what it looks at is not in the circuit. */
export function unitOf(
  { reading, reference, quantity }: AcChannel,
  readings: Reading[]
): string | undefined {
  const above = unitOfReading(reading, readings)
  const below = reference ? unitOfReading(reference, readings) : null
  if (above === undefined || below === undefined) {
    return undefined
  }
  switch (quantity) {
    case "gain":
      return "dB"
    case "phase":
    case "unwrappedPhase":
      return "°"
    case "groupDelay":
      return "s"
    case "magnitude":
      if (below === null) {
        return above
      }
      return above === below ? "" : above === "V" ? "Ω" : "S"
  }
}

/** Only a ratio of two voltages or two currents has a gain in dB. */
export const quantitiesFor = (
  { reading, reference }: Pick<AcChannel, "reading" | "reference">,
  readings: Reading[]
): AcQuantity[] =>
  (Object.keys(quantities) as AcQuantity[]).filter(
    (quantity) =>
      quantity !== "gain" ||
      (reference != null &&
        unitOfReading(reading, readings) === unitOfReading(reference, readings))
  )

/** The channel with something else to look at. Without a gain in dB, the ratio itself is the closest to it. */
export function withSubject(
  channel: AcChannel,
  subject: Partial<Pick<AcChannel, "reading" | "reference">>,
  readings: Reading[]
): AcChannel {
  const next = { ...channel, ...subject }
  return quantitiesFor(next, readings).includes(next.quantity)
    ? next
    : { ...next, quantity: "magnitude" }
}

/** How large a signal is, such as "1 V". */
export const amplitudeOf = ({
  kind,
  amplitude = 1,
  phase,
}: Schemas["ExcitationData"]) =>
  withPhase(amplitude, kind === "voltage" ? "V" : "A", phase || null)

/** The signal that the amplitudes come from, such as "1 V on VIN". */
export const signalOf = (excitation: Schemas["ExcitationData"]) =>
  `${amplitudeOf(excitation)} ${excitation.kind === "voltage" ? "on" : "from"} ${excitation.subject}`

const responseOf = (result: AcResult, { reading, reference }: AcChannel) =>
  result.responses.find(
    (response) =>
      response.reading === reading &&
      (response.reference ?? null) === (reference ?? null)
  )

/** Where the gain of a channel is 3 dB less in one trace, and why not. Nothing for another quantity. */
export const cutoffOf = (
  result: AcResult,
  channel: AcChannel,
  trace: number
) =>
  channel.quantity === "gain"
    ? responseOf(result, channel)?.traces[trace]
    : undefined

/** What a channel looks at in one trace. Null when that was not measured or is not valid. */
export const valuesOf = (result: AcResult, channel: AcChannel, trace: number) =>
  responseOf(result, channel)?.traces[trace][channel.quantity] ?? null

/** Whether the result has everything that the channels look at, valid or not. */
export const hasAll = (result: AcResult, channels: AcChannel[]) =>
  channels.every((channel) => responseOf(result, channel) !== undefined)
