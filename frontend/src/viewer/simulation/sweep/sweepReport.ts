import { exactQuantity, quantity } from "@/components/quantity"
import {
  noticesOfAnalysis,
  tookFact,
  type DetailGroup,
  type Notice,
  type Report,
} from "@/viewer/simulation/status"
import { keyOf, type SweepResult } from "@/viewer/simulation/sweep/sweep"
import type { SweepState } from "@/viewer/simulation/sweep/useSweepState"

/**
 * Whether every point of the sweep can be trusted, what went wrong, and what is calculated.
 * @param result Only of what is set now.
 */
export function sweepReport(
  state: SweepState,
  result: SweepResult | null
): Report {
  const total = result?.columns[0]?.values.length ?? 0
  const failed = result?.failed ?? []
  return {
    status: result && {
      name:
        failed.length === 0
          ? "Valid"
          : failed.length === total
            ? "Failed"
            : `${failed.length} of ${total} failed`,
      look: failed.length === 0 ? "good" : "bad",
    },
    notices: [
      ...noticesOfAnalysis(state),
      ...failed
        .slice(0, 1)
        .map((point): Notice => ({ kind: "failed", text: point.reason })),
      ...unevenEnds(state),
    ],
    details: {
      title: "Parameter sweep",
      groups: [
        settingsOf(state),
        ...(result ? [lastRun(result, state, total)] : []),
      ],
    },
  }
}

function settingsOf({ setup, isFresh, isStuck }: SweepState): DetailGroup {
  if (!setup?.x || !isFresh || isStuck) {
    return { name: "Simulation", facts: [] }
  }
  const points = setup.x.values.length
  const traces = setup.traces?.values.length ?? 1
  return {
    name: "Simulation",
    facts: [
      ["Points", `${points}`],
      ...(traces > 1
        ? ([
            ["Traces", `${traces}`],
            ["Simulations", `${points * traces}`],
          ] as [string, string][])
        : []),
    ],
  }
}

function lastRun(
  { failed, method, version }: SweepResult,
  { run }: SweepState,
  total: number
): DetailGroup {
  return {
    name: "Last run",
    facts: [
      ["Version", `${version}`],
      ...(method
        ? ([
            ["Simulator", method.simulator],
            [
              "Worst",
              `${quantity(method.balance.rest, "A")} left on ${method.balance.net}; ${quantity(method.balance.allowed, "A")} is allowed`,
            ],
          ] as [string, string][])
        : []),
      ...tookFact(run.took),
    ],
    help: [
      `The currents on every net add up at ${total - failed.length} of ${total} points.`,
      "All parts have the same temperature, and nothing warms itself up. A circuit that runs away does not show here.",
    ],
  }
}

/** Where the steps do not end at To, the last value is less. */
function unevenEnds({ setup, sweep, isFresh }: SweepState): Notice[] {
  if (!setup || !sweep || !isFresh) {
    return []
  }
  const axes = [
    ["Parameter", sweep.x, setup.x?.values],
    ["Traces", sweep.traces, setup.traces?.values],
  ] as const
  return axes.flatMap(([name, axis, values]) => {
    const last = values?.at(-1)
    if (!axis || axis.values || last === undefined || last === axis.to) {
      return []
    }
    const unit =
      setup.options.find((option) => keyOf(option) === keyOf(axis))?.unit ?? ""
    return [
      {
        kind: "note",
        text: `${name}: the last value is ${exactQuantity(last, unit)}, as the steps do not end at ${exactQuantity(axis.to, unit)}.`,
      },
    ]
  })
}
