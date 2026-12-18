import type { Schemas } from "@/api/client"
import { quantity } from "@/components/quantity"
import {
  amplitudeOf,
  type AcChannel,
  type AcResult,
} from "@/viewer/simulation/ac/ac"
import { notesOf } from "@/viewer/simulation/ac/acCurves"
import type { AcState } from "@/viewer/simulation/ac/useAcState"
import {
  incomplete,
  noticesOfAnalysis,
  noticesOfNotes,
  tookFact,
  type DetailGroup,
  type Report,
  type Status,
} from "@/viewer/simulation/status"

/**
 * Whether all traces can be trusted, what went wrong, and what is calculated.
 * @param result Only of what is set now.
 * @param gains The channels that show their −3 dB points.
 */
export function acReport(
  state: AcState,
  result: AcResult | null,
  gains: AcChannel[]
): Report {
  return {
    status: result && statusOf(result, state.isIncomplete),
    notices: [
      ...noticesOfAnalysis(state),
      ...(result ? noticesOfNotes(notesOf(result, gains)) : []),
      ...(result && state.isIncomplete ? [incomplete] : []),
    ],
    details: {
      title: "Frequency response",
      groups: [settingsOf(state), ...(result ? [lastRun(result, state)] : [])],
    },
  }
}

function statusOf({ failed, traces }: AcResult, isIncomplete: boolean): Status {
  const total = traces?.values.length ?? 1
  return failed.length === 0
    ? isIncomplete
      ? { name: "Incomplete", look: "warning" }
      : { name: "Valid", look: "good" }
    : failed.length === total
      ? { name: "Failed", look: "bad" }
      : { name: `${failed.length} of ${total} failed`, look: "bad" }
}

/** What the settings come to. */
function settingsOf({ setup, ac, isFresh, isStuck }: AcState): DetailGroup {
  const facts: [string, string][] = []
  if (setup && ac && isFresh && !isStuck && setup.frequencies !== null) {
    const traces = setup.traces?.values.length ?? 1
    facts.push(["Frequencies", `${setup.frequencies}`])
    if (ac.isLogarithmic !== false) {
      facts.push(["Per decade", `${ac.points}`])
    }
    if (traces > 1) {
      facts.push(
        ["Traces", `${traces}`],
        ["Points", `${setup.frequencies * traces}`]
      )
    }
  }
  if (setup && ac?.excitation) {
    facts.push(["Signal", biasOf(ac.excitation, setup.bench)])
  }
  return { name: "Simulation", facts }
}

function lastRun(
  { failed, traces, method, version }: AcResult,
  { run }: AcState
): DetailGroup {
  const total = traces?.values.length ?? 1
  return {
    name: "Last run",
    facts: [
      ["Version", `${version}`],
      ...(method
        ? ([
            ["Simulator", method.simulator],
            [
              "Worst",
              `${quantity(method.balance.rest, "A")} left on ${method.balance.net} at ${quantity(method.balance.hertz, "Hz")}; ${quantity(method.balance.allowed, "A")} is allowed`,
            ],
          ] as [string, string][])
        : []),
      ...tookFact(run.took),
    ],
    help: [
      `The operating point is right, every frequency has an answer, and the currents on every net add up, for ${total - failed.length} of ${total} ${total === 1 ? "trace" : "traces"}.`,
      "It is about small signals. Clipping, distortion and whether the circuit oscillates do not show here.",
    ],
  }
}

/** What the signal comes on top of. It stays as it is. */
function biasOf(
  excitation: Schemas["ExcitationData"],
  { sources }: Schemas["BenchView"]
): string {
  const { kind, subject } = excitation
  const source = sources.find(({ net }) => net === subject)
  return kind === "voltage" && source
    ? `${amplitudeOf(excitation)} AC on top of the ${quantity(source.volts, "V")} DC of ${subject}`
    : `${amplitudeOf(excitation)} AC on top of the direct current of ${subject}`
}
