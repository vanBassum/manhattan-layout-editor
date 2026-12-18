import { cn } from "cn"
import { Table2 } from "lucide-react"
import type { ReactElement } from "react"

import type { Floating } from "@/chart/ChartPanel"
import { colorOf } from "@/chart/palette"
import { quantity } from "@/components/quantity"
import { SelectMenu } from "@/components/SelectMenu"
import type { ShownChannel } from "@/viewer/simulation/channels/channelChart"
import type { CurveSpectrum } from "@/viewer/simulation/transient/spectrum/spectrum"

interface Props {
  /** Those that have a spectrum. */
  channels: ShownChannel[]
  reading: string
  /** Of the first trace in sight. Null as long as it cannot be read. */
  spectrumOf: (reading: string) => CurveSpectrum | null
  unitOf: (reading: string) => string
  /** Which trace it is, when there are several. */
  trace: string | null
  isDark: boolean
  /** False as long as there are no curves. */
  isMeasurable: boolean
  onReading: (reading: string) => void
}

interface Row {
  number: number
  hertz: number
  rms: number
  decibels: number
  /** Nothing more is known than that it is less. */
  isBelow: boolean
}

/** The fundamental and every harmonic of one channel, up to the tenth, in a window over the graph. */
export function harmonicsPanel(table: ReactElement<Props>): Floating {
  return {
    title: "Harmonics",
    icon: <Table2 />,
    corner: "bottom-right",
    isResizable: true,
    content: table.props.isMeasurable ? table : null,
  }
}

export function HarmonicTable({
  channels,
  reading,
  spectrumOf,
  unitOf,
  trace,
  isDark,
  onReading,
}: Props) {
  const spectrum = spectrumOf(reading)
  const unit = unitOf(reading)
  const own = channels.find(({ key }) => key === reading)
  const rows = spectrum && rowsOf(spectrum)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        {own && (
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: colorOf(own.look.hue, isDark) }}
          />
        )}
        <div className="min-w-0 flex-1">
          <SelectMenu
            label="Channel of the harmonics"
            value={reading}
            options={channels.map(({ key }, k) => ({
              value: key,
              name: `CH${k + 1} ${key}`,
            }))}
            onChange={onReading}
          />
        </div>
      </div>
      {trace && <p className="text-muted-foreground">{trace}</p>}
      {rows ? (
        <table className="w-full text-right tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th />
              {lines.map(({ name }) => (
                <th key={name} className="pl-3 font-normal">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.number}
                className={row.isBelow ? "text-muted-foreground" : undefined}
              >
                <th className="text-left font-semibold">H{row.number}</th>
                {lines.map(({ name, write }) => (
                  <td key={name} className="pl-3 whitespace-nowrap">
                    {write(row, spectrum, unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {spectrum.distortion && (
            <tfoot>
              <tr className="border-t">
                <th className="text-left font-semibold">THD</th>
                <td
                  colSpan={lines.length}
                  className={cn(
                    "font-semibold",
                    spectrum.isSettled === false && "text-warning"
                  )}
                >
                  {`${spectrum.distortion.isBelowLimit ? "< " : ""}${Number(
                    spectrum.distortion.percent.toPrecision(3)
                  )} %`}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      ) : (
        <p className="text-muted-foreground">
          {spectrum
            ? "This has no harmonics: it has several signals, or none."
            : "–"}
        </p>
      )}
    </div>
  )
}

/** The fundamental first. Without one signal there are no harmonics. */
function rowsOf({ reference, harmonics, limit }: CurveSpectrum): Row[] | null {
  if (!reference || harmonics.length === 0) {
    return null
  }
  return [
    { number: 1, ...reference, decibels: 0, isBelow: false },
    ...harmonics.map(({ number, hertz, rms, decibels }) => ({
      number,
      hertz,
      rms: rms ?? limit ?? 0,
      decibels,
      isBelow: rms === null,
    })),
  ]
}

const below = (row: Row, text: string) => `${row.isBelow ? "< " : ""}${text}`

/** One column for each; the harmonics are below each other. */
const lines: {
  name: string
  write: (row: Row, spectrum: CurveSpectrum, unit: string) => string
}[] = [
  { name: "Frequency", write: ({ hertz }) => quantity(hertz, "Hz") },
  { name: "RMS", write: (row, _, unit) => below(row, quantity(row.rms, unit)) },
  { name: "dBc", write: (row) => below(row, row.decibels.toFixed(1)) },
  {
    name: "%",
    write: (row, { reference }) =>
      below(
        row,
        `${Number(((100 * row.rms) / reference!.rms).toPrecision(3))}`
      ),
  },
]
