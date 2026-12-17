import { preciseQuantity, quantity } from "@/components/quantity"
import type { CurveSpectrum } from "@/viewer/simulation/transient/spectrum/spectrum"

interface Value {
  value: number
  /** Nothing more is known than that it is less than this. */
  isBelow?: boolean
}

interface Kind {
  name: string
  title: string
  /** What a spectrum is looked at for. */
  isMain?: boolean
  /** Null: that of the reading. */
  unit: "Hz" | "%" | "dBc" | null
  of: (spectrum: CurveSpectrum) => Value | null
}

const inDecibels = (
  rms: number | null | undefined,
  { reference }: CurveSpectrum
) => (rms && reference ? { value: 20 * Math.log10(rms / reference.rms) } : null)

const harmonic = (number: number): Kind => ({
  name: `H${number}`,
  title: `Harmonic ${number}`,
  unit: "dBc",
  of: ({ harmonics }) => {
    const own = harmonics.find((each) => each.number === number)
    return own ? { value: own.decibels, isBelow: own.rms === null } : null
  },
})

/** What is measured of a spectrum. The backend does that. */
export const spectrumKinds = {
  frequency: {
    name: "Fundamental",
    title: "Frequency of the fundamental, or else of the highest peak",
    unit: "Hz",
    of: ({ reference }) => reference && { value: reference.hertz },
  },
  h1: {
    name: "H1",
    title: "Level of the fundamental, RMS",
    unit: null,
    of: ({ reference }) => reference && { value: reference.rms },
  },
  thd: {
    name: "THD",
    title: "Total harmonic distortion, H2 to H10",
    isMain: true,
    unit: "%",
    of: ({ distortion }) =>
      distortion && {
        value: distortion.percent,
        isBelow: distortion.isBelowLimit,
      },
  },
  h2: harmonic(2),
  h3: harmonic(3),
  h4: harmonic(4),
  h5: harmonic(5),
  h6: harmonic(6),
  h7: harmonic(7),
  h8: harmonic(8),
  h9: harmonic(9),
  h10: harmonic(10),
  peak: {
    name: "Highest other",
    title: "The highest peak besides the fundamental",
    unit: "dBc",
    of: (spectrum) =>
      inDecibels(
        spectrum.peaks.find(({ hertz }) => hertz !== spectrum.reference?.hertz)
          ?.rms,
        spectrum
      ),
  },
  direct: {
    name: "DC",
    title: "What is always there",
    unit: null,
    of: ({ direct }) => ({ value: direct }),
  },
  limit: {
    name: "Reliable down to",
    title: "What is lower can be an error in the calculation",
    unit: "dBc",
    of: (spectrum) => inDecibels(spectrum.limit, spectrum),
  },
} satisfies Record<string, Kind>

export type SpectrumKind = keyof typeof spectrumKinds

/** For who did not choose yet. */
export const usualKinds: SpectrumKind[] = ["h1", "thd", "h2", "h3", "limit"]

/** The value, or the lowest and the highest when there are several spectra. With a dash where there is none. */
export function describeSpectrum(
  kind: SpectrumKind,
  spectra: (CurveSpectrum | null)[],
  unitOfReading: string
): { name: string; text: string; precise: string; isWarned?: boolean } {
  const { name, of, unit }: Kind = spectrumKinds[kind]
  const known = spectra.filter((spectrum) => spectrum !== null)
  const values = known.flatMap((spectrum) => of(spectrum) ?? [])
  if (values.length === 0) {
    const isUnchecked = kind === "limit" && known.length > 0
    return {
      name,
      text: isUnchecked ? "not checked" : "–",
      precise: "It has none",
      isWarned: isUnchecked,
    }
  }
  const ordered = [...values].sort((a, b) => a.value - b.value)
  const say = (write: (value: number, unit: string) => string) =>
    [
      ...new Set(
        [ordered[0], ordered[ordered.length - 1]].map(
          ({ value, isBelow }) =>
            `${isBelow ? "< " : ""}${write(value, unit ?? unitOfReading)}`
        )
      ),
    ].join(" – ")
  return {
    name,
    text: say((value, unit) =>
      unit === "dBc" ? `${value.toFixed(1)} dBc` : quantity(value, unit)
    ),
    precise: say(preciseQuantity),
    isWarned:
      kind === "thd" && known.some(({ isSettled }) => isSettled === false),
  }
}
