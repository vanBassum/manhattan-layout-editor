import { quantity } from "@/components/quantity"
import {
  incomplete,
  noticesOfAnalysis,
  noticesOfNotes,
  tookFact,
  type DetailGroup,
  type Notice,
  type Report,
  type Status,
} from "@/viewer/simulation/status"
import {
  binsToTellApart,
  isUnsettled,
  notesOfSpectrum,
} from "@/viewer/simulation/transient/spectrum/spectrum"
import {
  describe,
  noteOnSweep,
  unitOfSource,
  type TransientResult,
} from "@/viewer/simulation/transient/transient"
import {
  errorsOf,
  notesOf,
} from "@/viewer/simulation/transient/transientCurves"
import type { TransientState } from "@/viewer/simulation/transient/useTransientState"

/** More do not read at a glance. */
const maxErrors = 5

/**
 * Whether all traces can be trusted, what went wrong, and what is calculated.
 * @param result Only of what is set now.
 * @param isSpectrum Whether the spectrum shows, and not the curves over the time.
 */
export function transientReport(
  state: TransientState,
  result: TransientResult | null,
  isSpectrum: boolean
): Report {
  const isNotSettled = isSpectrum && result !== null && isUnsettled(result)
  return {
    status: result && statusOf(result, state.isIncomplete, isNotSettled),
    notices: [
      ...noticesOfAnalysis(state),
      ...sweepNotices(state),
      ...(isSpectrum ? spectrumNotices(state) : []),
      ...(result
        ? noticesOfNotes(isSpectrum ? notesOfSpectrum(result) : notesOf(result))
        : []),
      ...(result ? accuracyNotices(result, state.isIncomplete) : []),
      ...(isNotSettled
        ? [
            {
              kind: "uncertain",
              text: "The distortion still changes from one half of the analysis window to the other. A later Stop shows where it ends.",
            } as const,
          ]
        : []),
    ],
    details: {
      title: isSpectrum ? "Spectrum" : "Transient",
      groups: [
        signalsOf(state),
        settingsOf(state, isSpectrum),
        ...(result ? [lastRun(result, state), ...accuracyOf(result)] : []),
      ],
    },
  }
}

function statusOf(
  result: TransientResult,
  isIncomplete: boolean,
  isNotSettled: boolean
): Status {
  const { failed, curves, transient } = result
  const total = curves.length
  const warning = (name: string): Status => ({ name, look: "warning" })
  return failed.length === total
    ? { name: "Failed", look: "bad" }
    : failed.length > 0
      ? { name: `${failed.length} of ${total} failed`, look: "bad" }
      : isIncomplete
        ? warning("Incomplete")
        : transient.isVerified === false
          ? warning("Accuracy not checked")
          : isUnverified(result)
            ? warning("Accuracy not known")
            : isPoor(result)
              ? warning("Not accurate")
              : isNotSettled
                ? warning("Not settled")
                : { name: "Valid", look: "good" }
}

const isPoor = ({ curves }: TransientResult) =>
  curves.some((trace) => trace.curves.some(({ accuracy }) => accuracy?.isPoor))

const isUnverified = ({ transient, curves }: TransientResult) =>
  transient.isVerified === false ||
  curves.some(({ notVerified }) => notVerified !== null)

function accuracyNotices(
  result: TransientResult,
  isIncomplete: boolean
): Notice[] {
  return [
    ...(isIncomplete ? [incomplete] : []),
    ...(result.transient.isVerified === false
      ? [
          {
            kind: "uncertain",
            text: "The accuracy check is off, so nothing is known of the error.",
          } as const,
        ]
      : isPoor(result)
        ? [
            {
              kind: "uncertain",
              text: "For some curves the calculation can be off by more than 1 %. A smaller Max step helps.",
            } as const,
          ]
        : []),
  ]
}

/** A too short measurement has no spectrum: a button makes it longer. */
function spectrumNotices({ setup, run, standing, change }: TransientState) {
  const problem =
    setup?.spectrum.problem ??
    (standing === "current"
      ? run.result?.spectrum?.traces
          .map(({ problem }) => problem)
          .find((each) => each !== null)
      : null)
  if (!problem) {
    return []
  }
  const { message, stop, maxStep } = problem
  const notice: Notice = {
    kind: "input",
    text: message,
    actions: change
      ? [
          ...(stop != null
            ? [
                {
                  label: `Set Stop to ${quantity(stop, "s", 4)}`,
                  onClick: () => change({ stop }),
                },
              ]
            : []),
          ...(maxStep != null
            ? [
                {
                  label: `Set Max step to ${quantity(maxStep, "s")}`,
                  onClick: () => change({ maxStep }),
                },
              ]
            : []),
        ]
      : [],
  }
  return [notice]
}

/** What the settings come to. The simulator takes more steps where it has to. */
function settingsOf(
  { setup, isFresh, isStuck }: TransientState,
  isSpectrum: boolean
): DetailGroup {
  const facts: [string, string][] = []
  const time = setup?.time
  if (setup && time && isFresh && !isStuck) {
    const traces = setup.traces?.values.length ?? 1
    facts.push(["Steps", `${stepsAtLeast(time.steps ?? 0)} or more`])
    if (traces > 1) {
      facts.push(["Traces", `${traces}`])
    }
  }
  const stretch = setup?.spectrum.stretch
  if (isSpectrum && stretch?.spacing) {
    facts.push(
      ["Bins", quantity(stretch.spacing, "Hz")],
      [
        "Tells apart",
        quantity(
          stretch.spacing * binsToTellApart[stretch.window ?? "blackmanHarris"],
          "Hz"
        ),
      ]
    )
  }
  return { facts }
}

const stepsAtLeast = (steps: number) =>
  Number(steps.toPrecision(2)).toLocaleString("en")

function lastRun(result: TransientResult, { run }: TransientState) {
  const { failed, curves, method, version } = result
  const total = curves.length
  const group: DetailGroup = {
    name: "Last run",
    facts: [
      ["Version", `${version}`],
      ["Steps", stepsOf(result)],
      ...(method
        ? ([
            ["Simulator", method.simulator],
            [
              "Worst",
              `${quantity(method.balance.rest, "A")} left on ${method.balance.net} at ${quantity(method.balance.seconds, "s")}; ${quantity(method.balance.allowed, "A")} is allowed`,
            ],
          ] as [string, string][])
        : []),
      ...tookFact(run.took),
    ],
    texts: [
      `The circuit was followed to the end, the sources did what was asked, and the currents on every net add up, for ${total - failed.length} of ${total} ${total === 1 ? "trace" : "traces"}.`,
      ...(curves.some(({ isSummary }) => isSummary)
        ? [
            "The graph has the lowest and the highest of every stretch. Zoom in for all of them.",
          ]
        : []),
    ],
  }
  return group
}

/** How far the calculation can be off, as the check with half the steps found. */
function accuracyOf(result: TransientResult): DetailGroup[] {
  const errors = errorsOf(result)
  if (result.transient.isVerified === false || errors.length === 0) {
    return []
  }
  return [
    {
      name: "How far the calculation can be off",
      facts: errors
        .slice(0, maxErrors)
        .map(({ reading, unit, within }) => [
          reading,
          `±${quantity(within, unit)}`,
        ]),
      texts: [
        "Everything was calculated once more with half the steps. This is the largest difference of any value, at any moment.",
        ...(errors.length > maxErrors
          ? [
              `And ${errors.length - maxErrors} more, all a smaller part of their curve.`,
            ]
          : []),
        isPoor(result)
          ? "For some that is more than 1 % of the curve. A smaller Max step helps."
          : "That is less than 1 % of each curve.",
        "It is an estimate of the calculation and no guarantee. How well the models fit your parts is not in it.",
      ],
    },
  ]
}

/** Such as "2,034" or "2,034 to 5,120", as every trace has its own. */
function stepsOf({ curves }: TransientResult): string {
  const counts = curves.map(({ steps }) => steps).filter((steps) => steps > 0)
  const texts = [Math.min(...counts), Math.max(...counts)].map((count) =>
    count.toLocaleString("en")
  )
  return counts.length === 0 ? "0" : [...new Set(texts)].join(" to ")
}

/** A sweep over a source with a signal changes it only before t = 0. */
function sweepNotices({ transient }: TransientState): Notice[] {
  const note =
    transient && transient.hasTraces !== false
      ? noteOnSweep(transient.traces, transient.signals)
      : null
  return note ? [{ kind: "note", text: note }] : []
}

/** What every source does from t = 0. */
function signalsOf({ transient }: TransientState): DetailGroup {
  return {
    name: "From t = 0",
    facts: (transient?.signals ?? []).flatMap((signal) =>
      signal.waveform
        ? [
            [
              signal.subject,
              describe(signal.waveform, unitOfSource(signal)),
            ] as [string, string],
          ]
        : []
    ),
  }
}
