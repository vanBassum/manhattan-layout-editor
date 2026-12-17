import { cn } from "cn"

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

/** The fundamental and every harmonic of one channel side by side, up to the tenth. */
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
    <section
      aria-label="Harmonics"
      className="flex shrink-0 gap-4 border-t px-3 py-2 text-[13px]"
    >
      <div className="w-32 shrink-0 space-y-1">
        <p className="font-semibold">Harmonics</p>
        <SelectMenu
          label="Channel of the harmonics"
          value={reading}
          options={channels.map(({ key }, k) => ({
            value: key,
            name: `CH${k + 1} ${key}`,
          }))}
          onChange={onReading}
        />
        {own && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: colorOf(own.look.hue, isDark) }}
            />
            {trace ?? "This measurement"}
          </p>
        )}
      </div>
      {rows ? (
        <table className="min-w-0 flex-1 text-right tabular-nums">
          <thead>
            <tr>
              <th />
              {rows.map(({ number }) => (
                <th key={number} className="font-semibold">
                  H{number}
                </th>
              ))}
              {spectrum.distortion && <th className="font-semibold">THD</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ name, write }) => (
              <tr key={name}>
                <th className="text-left text-xs font-normal text-muted-foreground">
                  {name}
                </th>
                {rows.map((row) => (
                  <td
                    key={row.number}
                    className={
                      row.isBelow ? "text-muted-foreground" : undefined
                    }
                  >
                    {write(row, spectrum, unit)}
                  </td>
                ))}
                {spectrum.distortion && (
                  <td
                    className={cn(
                      "font-semibold",
                      spectrum.isSettled === false && "text-warning"
                    )}
                  >
                    {name === "%" &&
                      `${spectrum.distortion.isBelowLimit ? "< " : ""}${Number(
                        spectrum.distortion.percent.toPrecision(3)
                      )}`}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="self-center text-muted-foreground">
          {spectrum
            ? "This has no harmonics: it has several signals, or none."
            : "–"}
        </p>
      )}
    </section>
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

/** One line for each; the harmonics are side by side. */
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
