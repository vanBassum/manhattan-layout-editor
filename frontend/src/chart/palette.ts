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
  return `oklch(${lightness.toFixed(3)} ${(chroma * 0.85).toFixed(3)} ${hue})`
}
