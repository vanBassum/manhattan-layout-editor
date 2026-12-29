import type { Schemas } from "@/api/client"
import { quantity } from "@/components/quantity"

/** A change to what a circuit does, and not to how it is drawn. It shows before it is saved. */
export type CircuitEdit = Schemas["CircuitEdit"]

/** What an edit is about. A later edit with the same target takes the place of the one before it. */
export function targetOf(edit: CircuitEdit): string {
  switch (edit.type) {
    case "set_value":
    case "set_trimmer":
      return `${edit.type} ${edit.reference}`
    case "set_source":
      return `${edit.type} ${edit.net}`
    // Taking a supply away takes the place of what was set on it, and the other way round.
    case "set_supply":
    case "remove_supply":
      return `supply ${edit.name}`
    case "set_meter":
    case "remove_meter":
      return `meter ${edit.name}`
    case "set_plotter":
    case "remove_plotter":
      return `plotter ${edit.name}`
    case "set_sweeper":
    case "remove_sweeper":
      return `sweeper ${edit.name}`
    case "rename_instrument":
      return `name of ${edit.name}`
    case "set_model":
      return `${edit.type} ${edit.value}`
    case "set_limits":
      return `${edit.type} ${edit.name}`
    case "use_limits":
      return `${edit.type} ${edit.references.join()}`
    case "set_temperature":
    case "set_sweep":
    case "set_channels":
    case "set_x_axis":
    case "set_ac":
    case "set_ac_channels":
    case "set_transient":
    case "set_transient_channels":
    case "set_spectrum":
      return edit.type
  }
}

/** An edit as a setting and what it becomes, such as "RV1" and "80 %". */
export function partsOf(edit: CircuitEdit): [setting: string, text: string] {
  switch (edit.type) {
    case "set_value":
      return [edit.reference, edit.value || "no value"]
    case "set_trimmer":
      return [
        edit.reference,
        edit.percent === null ? "not set" : `${edit.percent} %`,
      ]
    case "set_source":
      return [edit.net, edit.volts === null ? "no source" : `${edit.volts} V`]
    case "set_supply":
      return [edit.name, supplyText(edit)]
    case "remove_supply":
    case "remove_meter":
    case "remove_plotter":
    case "remove_sweeper":
      return [edit.name, "not on the bench"]
    case "set_sweeper":
      return [edit.name, sweeperText(edit)]
    case "set_plotter":
      return [edit.name, plotterText(edit)]
    case "set_meter":
      return [edit.name, `${edit.negative} to ${edit.positive}`]
    case "rename_instrument":
      return [edit.name, `called ${edit.newName}`]
    case "set_model":
      return [
        `Model of ${edit.value}`,
        edit.text === null ? "no model" : (edit.text.split(/\s+/)[1] ?? ""),
      ]
    case "set_temperature":
      return ["Temperature Chamber", chamberText(edit)]
    case "set_sweep":
      return ["The sweep", edit.sweep ? "this one" : "no sweep"]
    case "set_channels":
      return ["The channels", "these"]
    case "set_x_axis":
      return [
        "The x-axis",
        edit.x
          ? edit.x.isAbsolute
            ? `|${edit.x.reading}|`
            : edit.x.reading
          : "the parameter of the sweep",
      ]
    case "set_ac":
      return [
        "The frequency response",
        edit.ac ? `${edit.ac.from} to ${edit.ac.to} Hz` : "not set",
      ]
    case "set_ac_channels":
      return ["The channels of the frequency response", "these"]
    case "set_transient":
      return [
        "The measurement over the time",
        edit.transient ? "this one" : "not set",
      ]
    case "set_transient_channels":
      return ["The channels over the time", "these"]
    case "set_spectrum":
      return ["The spectrum", edit.spectrum ? "this part" : "by itself"]
    case "set_limits":
      return [`Limits ${edit.name}`, edit.set ? "these" : "no limits"]
    case "use_limits":
      return [
        `Limits of ${edit.references.join(", ")}`,
        edit.limits ?? "by its value",
      ]
  }
}

const supplyText = (supply: Schemas["CircuitEditSetSupply"]) =>
  `${supply.formula || quantity(supply.value, supply.kind === "voltage" ? "V" : "A")} from ${supply.negative} to ${supply.positive}`

const plotterText = ({ x, y, series }: Schemas["CircuitEditSetPlotter"]) =>
  `${y || "nothing"} against ${x || "nothing"}${series ? ` by ${series}` : ""}`

const chamberText = ({
  celsius,
  formula,
}: Schemas["CircuitEditSetTemperature"]) =>
  celsius === null ? "not on the bench" : formula || `${celsius} °C`

const sweeperText = (sweeper: Schemas["CircuitEditSetSweeper"]) => {
  const { target, start, end } = sweeper
  const unit = target?.endsWith(".Current")
    ? "A"
    : target?.endsWith(".Temperature")
      ? "°C"
      : "V"
  return target
    ? `${target} from ${quantity(start, unit)} to ${quantity(end, unit)}`
    : "nothing"
}

/** What was done, as the history keeps it. */
export function summaryOf(edits: CircuitEdit[]): string {
  const all = sentence(edits.map(phraseOf).join(", "))
  return all.length <= longestSummary
    ? all
    : sentence(`${phraseOf(edits[0])}, and ${edits.length - 1} more`).slice(
        0,
        longestSummary
      )
}

/** The backend takes no more. */
const longestSummary = 200

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function phraseOf(edit: CircuitEdit): string {
  switch (edit.type) {
    case "set_value":
      return edit.value
        ? `set ${edit.reference} to ${edit.value}`
        : `clear the value of ${edit.reference}`
    case "set_trimmer":
      return edit.percent === null
        ? `forget how ${edit.reference} is set`
        : `set ${edit.reference} to ${edit.percent} %`
    case "set_source":
      return edit.volts === null
        ? `remove the source on ${edit.net}`
        : `put ${edit.volts} V on ${edit.net}`
    case "set_supply":
      return `set ${edit.name} to ${supplyText(edit)}`
    case "remove_supply":
    case "remove_meter":
    case "remove_plotter":
    case "remove_sweeper":
      return `take ${edit.name} off the bench`
    case "set_meter":
      return `measure ${edit.name} from ${edit.negative} to ${edit.positive}`
    case "set_plotter":
      return `plot ${plotterText(edit)} on ${edit.name}`
    case "set_sweeper":
      return `sweep ${sweeperText(edit)} with ${edit.name}`
    case "rename_instrument":
      return `rename ${edit.name} to ${edit.newName}`
    case "set_model":
      return edit.text === null
        ? `remove the model of ${edit.value}`
        : `set the model of ${edit.value}`
    case "set_temperature":
      return edit.celsius === null
        ? "take the temperature chamber off the bench"
        : `set the temperature chamber to ${chamberText(edit)}`
    case "set_sweep":
      return !edit.sweep
        ? "remove the sweep"
        : edit.sweep.isEnabled === false
          ? "switch the sweep off"
          : `sweep ${edit.sweep.x.subject ?? "the temperature"}`
    case "set_channels":
      return "choose the channels"
    case "set_x_axis":
      return "choose what is along the x-axis"
    case "set_ac":
      return edit.ac
        ? `measure from ${edit.ac.from} to ${edit.ac.to} Hz`
        : "remove the frequency response"
    case "set_ac_channels":
      return "choose the channels of the frequency response"
    case "set_transient": {
      const signals = (edit.transient?.signals ?? [])
        .filter(({ waveform }) => waveform)
        .map(({ subject, waveform }) => `a ${waveform!.type} on ${subject}`)
      return edit.transient
        ? `measure over the time with ${signals.join(" and ") || "no signals"}`
        : "remove the measurement over the time"
    }
    case "set_transient_channels":
      return "choose the channels over the time"
    case "set_spectrum":
      return edit.spectrum
        ? "choose what the spectrum is of"
        : "let the spectrum choose its part by itself"
    case "set_limits":
      return edit.set
        ? `set the limits ${edit.name}`
        : `remove the limits ${edit.name}`
    case "use_limits":
      return edit.limits === null
        ? `find the limits of ${edit.references.join(", ")} by value`
        : `give ${edit.references.join(", ")} the limits ${edit.limits}`
  }
}
