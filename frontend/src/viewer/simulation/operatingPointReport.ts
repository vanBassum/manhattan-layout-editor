import type { Schemas } from "@/api/client"
import { quantity } from "@/components/quantity"
import type {
  DetailGroup,
  Notice,
  Report,
  Status,
} from "@/viewer/simulation/status"

/** Failed: there is no answer from the backend. */
export type MeasurementState =
  Schemas["MeasurementStatus"] | "measuring" | "failed"

const statuses: Record<MeasurementState, Status> = {
  measuring: { name: "Measuring", look: "idle" },
  valid: { name: "Valid", look: "good" },
  notMeasured: { name: "Not measured", look: "idle" },
  invalid: { name: "Invalid", look: "bad" },
  failed: { name: "Failed", look: "bad" },
}

/**
 * Whether the readings of the circuit at rest can be trusted, and how that was found out.
 * @param measurement Only of the circuit as it is now.
 */
export function operatingPointReport({
  state,
  measurement,
  error,
  onMeasureAgain,
}: {
  state: MeasurementState
  measurement: Schemas["OperatingPointView"] | undefined
  error: Error | null
  onMeasureAgain: () => void
}): Report {
  const notices: Notice[] = [
    ...(error ? [{ kind: "failed", text: error.message } as const] : []),
    ...(measurement?.problem
      ? [{ kind: "failed", text: measurement.problem } as const]
      : []),
  ]
  return {
    status: statuses[state],
    notices,
    details: {
      title: "DC operating point",
      groups: measurement ? groupsOf(measurement) : [],
    },
    retry:
      state === "invalid" || state === "failed" ? onMeasureAgain : undefined,
  }
}

const yesNo = (isGood: boolean) => (isGood ? "Yes" : "No")

function groupsOf({
  status,
  version,
  temperature,
  trimmers,
  method,
}: Schemas["OperatingPointView"]): DetailGroup[] {
  return [
    {
      name: "Checks",
      facts: [
        ["Nothing is missing", yesNo(status !== "notMeasured")],
        ...(status !== "notMeasured"
          ? ([["The circuit has a solution", yesNo(method !== null)]] as [
              string,
              string,
            ][])
          : []),
        ...(method
          ? ([
              ["The currents on every net add up", yesNo(status === "valid")],
            ] as [string, string][])
          : []),
      ],
    },
    {
      name: "Last run",
      facts: [
        ["Version", `${version}`],
        [
          "At",
          [
            `${temperature} °C`,
            ...trimmers.map((t) => `${t.reference} ${t.percent} %`),
          ].join(", "),
        ],
        ...(method
          ? ([
              ["Simulator", method.simulator],
              [
                "Tolerance",
                `${method.tolerances.relative}, ${quantity(method.tolerances.volts, "V")}, ${quantity(method.tolerances.amps, "A")}`,
              ],
              [
                "Worst",
                `${quantity(method.balance.rest, "A")} left on ${method.balance.net}; ${quantity(method.balance.allowed, "A")} is allowed`,
              ],
            ] as [string, string][])
          : []),
      ],
      texts: ["Oscillation and parts that warm up do not show here."],
    },
  ]
}
