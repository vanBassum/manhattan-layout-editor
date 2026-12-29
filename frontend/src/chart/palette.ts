/**
 * The hues of a chart, in the order in which they are given out: this order keeps neighbours apart, also for who does not
 * see all colours. Checked for colour blindness and contrast, on light and on dark.
 */
export const hues = [
  { name: "Blue", light: "#257de0", dark: "#338ced", chroma: 0.171, hue: 255 },
  { name: "Orange", light: "#f47230", dark: "#e76624", chroma: 0.177, hue: 44 },
  { name: "Aqua", light: "#00b894", dark: "#00a888", chroma: 0.135, hue: 172 },
  { name: "Yellow", light: "#f2a600", dark: "#d28e05", chroma: 0.164, hue: 76 },
  { name: "Pink", light: "#ee7fac", dark: "#e24d8b", chroma: 0.144, hue: 356 },
  { name: "Green", light: "#008a17", dark: "#0aac23", chroma: 0.18, hue: 144 },
  {
    name: "Violet",
    light: "#6a4ce2",
    dark: "#9887ef",
    chroma: 0.216,
    hue: 286,
  },
  { name: "Red", light: "#ec4647", dark: "#eb6263", chroma: 0.203, hue: 25 },
]

export const colorOf = (slot: number, isDark: boolean) =>
  hues[slot % hues.length][isDark ? "dark" : "light"]

/**
 * One of several shades of a hue. The first is the closest to the background, and still clear on it; the last stands out
 * the most. So on light they go from light to dark, and on dark the other way around.
 */
export function shadeOf(
  slot: number,
  index: number,
  count: number,
  isDark: boolean
) {
  if (count < 2) {
    return colorOf(slot, isDark)
  }
  const { chroma, hue } = hues[slot % hues.length]
  const [first, last] = isDark ? [0.45, 0.86] : [0.76, 0.36]
  const lightness = first + ((last - first) * index) / (count - 1)
  return hexOf(lightness, chroma * 0.85, hue)
}

/** For more of them than there are hues: after those, light and dark shades of the same hues. */
export function manyColorOf(slot: number, isDark: boolean) {
  const round = Math.floor(slot / hues.length)
  return round === 0
    ? colorOf(slot, isDark)
    : shadeOf(slot, (round - 1) % 2, 2, isDark)
}

/** From OKLCH, in which equal steps look equal. In hex, as not every program that opens a picture knows OKLCH. */
function hexOf(lightness: number, chroma: number, hue: number) {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((linear) => {
      const light = Math.min(1, Math.max(0, linear))
      const value =
        light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055
      return Math.round(value * 255)
        .toString(16)
        .padStart(2, "0")
    })
    .join("")}`
}
