import { areAllNamed, placesOf } from "@/chart/calloutPlaces"
import { minorTicksOf, rasterLines, ticksOf } from "@/chart/layout"
import { flag as flagSize, hasRoom, placesOfLimits } from "@/chart/limitPlaces"
import { xOf } from "@/chart/ownX"
import { positionOf } from "@/chart/range"
import type { Axis, Sight } from "@/chart/sight"
import { axisTitle, tickText, xTickText } from "@/chart/ticks"
import type { ChartCurve, ChartData } from "@/chart/types"

/**
 * The values of every curve, a row for each value of x. A value that is not there is left empty. When the curves have
 * values of x of their own, each gets rows of its own, with its name in front.
 */
export function csvOf({ x, curves }: ChartData, decimal: "." | ","): string {
  const separator = decimal === "," ? ";" : ","
  const number = (value: number | null) =>
    value === null ? "" : `${value}`.replace(".", decimal)
  const text = (value: string) => `"${value.replaceAll('"', '""')}"`
  const head = (name: string, unit: string) =>
    text(`${name}${unit && ` (${unit})`}`)
  const rows = curves.some((curve) => curve.x)
    ? rowsByTrace()
    : [
        [
          head(x.label, x.unit),
          ...curves.map((curve) => head(nameOf(curve), curve.unit)),
        ],
        ...x.values.map((value, k) => [
          number(value),
          ...curves.map(({ values }) => number(values[k])),
        ]),
      ]

  function rowsByTrace(): string[][] {
    const columns = [
      ...new Map(curves.map(({ column, unit }) => [column, unit])),
    ]
    const traces = [...new Set(curves.map(({ row }) => row))]
    const hasNames = traces.some((trace) => trace !== null)
    return [
      [
        head(x.label, x.unit),
        ...(hasNames ? [text("Trace")] : []),
        ...columns.map(([column, unit]) => head(column, unit)),
      ],
      ...traces.flatMap((trace) => {
        const own = curves.filter(({ row }) => row === trace)
        const inOrder = columns.map(([column]) =>
          own.find((curve) => curve.column === column)
        )
        const name = hasNames ? [text(trace ?? "")] : []
        return xOf(own[0], x).map((value, k) => [
          number(value),
          ...name,
          ...inOrder.map((curve) => number(curve?.values[k] ?? null)),
        ])
      }),
    ]
  }
  // The mark at the start tells Excel that µ and ° are in UTF-8.
  return `\ufeff${rows.map((row) => row.join(separator)).join("\r\n")}\r\n`
}

const nameOf = ({ column, row }: ChartCurve) =>
  row === null ? column : `${column} ${row}`

/** Always the same size, so that pictures of two measurements can be laid beside each other. */
export const pictureSize = { width: 1200, height: 675 }

const box = { left: 80, right: 80, top: 84, bottom: 60 }
const ink = "#1f2328"
const faint = "#e3e7eb"
const fainter = "#f1f3f5"
const warning = "#e08a00"

/** What is in sight, as a picture that can be made larger without loss. The data has to be in the colours for light. */
export function svgOf(
  {
    x,
    scales,
    curves,
    raster,
    callouts = [],
    hasCalloutNames,
    areCalloutsSmall,
    floor,
    limits = [],
  }: ChartData,
  sight: Sight,
  { title, hasGrid }: { title: string; hasGrid: boolean }
): string {
  const { width, height } = pictureSize
  const right = width - box.right
  const bottom = height - box.bottom
  const leftOf = (value: number) =>
    box.left +
    positionOf(value, sight.x.range, sight.x.isLog) * (right - box.left)
  const topOf = (value: number, { range, isLog }: Axis) =>
    bottom - positionOf(value, range, isLog) * (bottom - box.top)
  const line = (from: number[], to: number[], stroke: string) =>
    `<path d="M${from.map(round).join(" ")}L${to.map(round).join(" ")}" stroke="${stroke}" fill="none"/>`
  const text = (
    content: string,
    left: number,
    top: number,
    { anchor = "middle", fill = ink, more = "" } = {}
  ) =>
    `<text x="${round(left)}" y="${round(top)}" text-anchor="${anchor}" fill="${fill}" ${more}>${escaped(content)}</text>`

  const { areas, flags, said } = placesOfLimits(
    limits,
    x,
    (value) => leftOf(value) - box.left,
    right - box.left
  )
  const parts: string[] = []
  if (floor) {
    const top = Math.max(box.top, topOf(floor.value, sight.y[floor.scale]))
    if (top < bottom) {
      parts.push(
        `<rect x="${box.left}" y="${round(top)}" width="${right - box.left}" height="${round(bottom - top)}" fill="${fainter}"/>`,
        text(floor.name, box.left + 8, bottom - 6, {
          anchor: "start",
          fill: "#626b75",
        })
      )
    }
  }
  if (hasGrid) {
    for (const tick of minorTicksOf(sight.x.range, sight.x.isLog)) {
      const left = leftOf(tick)
      parts.push(line([left, box.top], [left, bottom], fainter))
    }
  }
  for (const tick of raster
    ? rasterLines(sight.x.range, raster.across)
    : ticksOf(sight.x.range, sight.x.isLog, 10)) {
    const left = leftOf(tick)
    if (hasGrid) {
      parts.push(line([left, box.top], [left, bottom], faint))
    }
    const value = xTickText(x, tick)
    if (hasRoom(value, left - box.left, said)) {
      parts.push(text(value, left, bottom + 20))
    }
  }
  parts.push(
    text(axisTitle(x), (box.left + right) / 2, height - 14, {
      more: 'font-weight="600"',
    })
  )
  scales.slice(0, 2).forEach((scale, k) => {
    const axis = sight.y[scale.id]
    const isLeft = k === 0
    const fill = scale.color ?? ink
    for (const tick of raster
      ? rasterLines(axis.range, raster.down)
      : ticksOf(axis.range, axis.isLog, 8, scale.step)) {
      const top = topOf(tick, axis)
      if (hasGrid && isLeft) {
        parts.push(line([box.left, top], [right, top], faint))
      }
      parts.push(
        text(
          tickText(tick, scale.unit),
          isLeft ? box.left - 8 : right + 8,
          top + 4,
          { anchor: isLeft ? "end" : "start", fill }
        )
      )
    }
    const side = isLeft ? 16 : width - 8
    const middle = (box.top + bottom) / 2
    parts.push(
      text(axisTitle(scale), side, middle, {
        fill,
        more: `font-weight="600" transform="rotate(-90 ${side} ${middle})"`,
      })
    )
    const edge = isLeft ? box.left : right
    parts.push(line([edge, box.top], [edge, bottom], ink))
  })
  parts.push(line([box.left, bottom], [right, bottom], ink))

  const pathOf = (curve: ChartCurve) => {
    const axis = sight.y[curve.scale]
    const points = curve.values.map((value, k) =>
      value === null || (axis.isLog && value <= 0)
        ? null
        : `${round(leftOf(xOf(curve, x)[k]))} ${round(topOf(value, axis))}`
    )
    const path = points
      .map((point, k) => point && `${points[k - 1] ? "L" : "M"}${point}`)
      .filter(Boolean)
      .join("")
    // A point without neighbours is a line without length: its round end makes it a dot.
    const dots = points
      .filter((point, k) => point && !points[k - 1] && !points[k + 1])
      .map((point) => `M${point}h0`)
      .join("")
    return (
      `<path d="${path}" stroke="${curve.color}" stroke-width="2" stroke-linejoin="round" fill="none"/>` +
      (dots &&
        `<path d="${dots}" stroke="${curve.color}" stroke-width="6" stroke-linecap="round"/>`)
    )
  }
  const starts = flags.flatMap(({ left, x }) => [
    line(
      [box.left + left, box.top],
      [box.left + left, bottom],
      warning
    ).replace("/>", ' stroke-dasharray="4 3"/>'),
    x === null
      ? ""
      : text(x, box.left + left, bottom + 20, { more: 'font-weight="600"' }),
  ])
  const names = flags.flatMap(({ text: name, flag }) => {
    if (!flag) {
      return []
    }
    const left = box.left + flag.left
    const top = box.top + 6 + flag.lane * flagSize.lane
    return [
      `<rect x="${round(left)}" y="${top}" width="${round(flag.width)}" height="${flagSize.height}" rx="5" fill="#ffffff" stroke="${warning}"/>`,
      text(name, left + flag.width / 2, top + 16, {
        more: 'font-weight="600"',
      }),
    ]
  })

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="Inter, Arial, sans-serif" font-size="12">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<clipPath id="plot"><rect x="${box.left}" y="${box.top}" width="${right - box.left}" height="${bottom - box.top}"/></clipPath>`,
    text(title, box.left, 24, {
      anchor: "start",
      more: 'font-size="16" font-weight="600"',
    }),
    ...legendOf(curves, right - box.left).map(
      ({ name, color, left, top }) =>
        line([left, top - 4], [left + 16, top - 4], color).replace(
          "/>",
          ' stroke-width="3"/>'
        ) + text(name, left + 21, top, { anchor: "start" })
    ),
    ...areas.map(
      ({ left, width }) =>
        `<rect x="${round(box.left + left)}" y="${box.top}" width="${round(width)}" height="${bottom - box.top}" fill="#fff8e8"/>`
    ),
    ...parts,
    ...starts,
    `<g clip-path="url(#plot)">`,
    ...curves.map((curve) => pathOf(curve)),
    ...names,
    ...placesOf(callouts, curves, sight).map(
      ({ callout, curve: { color }, across, up }) => {
        const top = bottom - up * (bottom - box.top)
        const name = (
          left: number,
          top: number,
          anchor: "start" | "end" = "start"
        ) =>
          (hasCalloutNames ?? areAllNamed(callouts))
            ? text(callout.text, left, top, {
                anchor,
                // So that it can be read over a curve.
                more: 'font-weight="600" stroke="#ffffff" stroke-width="3" paint-order="stroke"',
              })
            : ""
        if (across === null) {
          return (
            line([box.left, top], [right, top], color).replace(
              "/>",
              ' stroke-dasharray="4 3"/>'
            ) + name(box.left + 10, top - box.top > 20 ? top - 6 : top + 15)
          )
        }
        const left = box.left + across * (right - box.left)
        return (
          `<circle cx="${round(left)}" cy="${round(top)}" r="${areCalloutsSmall ? 3 : 4}" fill="#ffffff" stroke="${color}" stroke-width="${areCalloutsSmall ? 1.5 : 2}"/>` +
          (across < 0.5
            ? name(left + 10, top + 14)
            : name(left - 10, top + 14, "end"))
        )
      }
    ),
    "</g></svg>",
  ].join("\n")
}

/** A name for every curve. When those do not fit, only for the first and the last of each column. */
function legendOf(curves: ChartCurve[], width: number) {
  const place = (shown: ChartCurve[]) => {
    let left = box.left
    let top = 46
    return shown.map((curve) => {
      const name = nameOf(curve)
      const length = 36 + name.length * 7
      if (left + length > box.left + width) {
        left = box.left
        top += 17
      }
      const item = { name, color: curve.color, left, top }
      left += length
      return item
    })
  }
  const all = place(curves)
  const isFull = all.some(({ top }) => top > box.top - 10)
  return isFull
    ? place(
        [...new Set(curves.map(({ column }) => column))].flatMap((column) => {
          const own = curves.filter((curve) => curve.column === column)
          return own.length > 1 ? [own[0], own[own.length - 1]] : own
        })
      )
    : all
}

const round = (value: number) => Math.round(value * 100) / 100

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** The same picture in pixels, with two for each of its own so that it stays sharp. */
export async function pngOf(svg: string): Promise<Blob> {
  const image = new Image()
  const source = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
  try {
    image.src = source
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = 2 * pictureSize.width
    canvas.height = 2 * pictureSize.height
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("The picture was not made.")),
        "image/png"
      )
    )
  } finally {
    URL.revokeObjectURL(source)
  }
}

export function download(name: string, content: Blob) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(content)
  // Not every system takes these in the name of a file.
  link.download = name.replace(/[\\/:*?"<>|]/g, "-")
  link.click()
  // The browser takes it after the click, and not during it.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

const muted = "#626b75"

/**
 * The windows that float over a graph, for in its picture: each where it is on the screen, as a part of the room,
 * with its text and its coloured marks. On paper, whatever the screen looks like.
 */
export function panelsSvgOf(layer: HTMLElement): string {
  const room = layer.getBoundingClientRect()
  const { width, height } = pictureSize
  return [...layer.querySelectorAll<HTMLElement>(":scope > section")]
    .map((panel, k) => {
      const own = panel.getBoundingClientRect()
      const free = (size: number, roomSize: number, at: number, own: number) =>
        roomSize > own ? (at / (roomSize - own)) * (size - own) : 0
      const left = round(
        Math.max(0, free(width, room.width, own.left - room.left, own.width))
      )
      const top = round(
        Math.max(0, free(height, room.height, own.top - room.top, own.height))
      )
      const inside = (rect: DOMRect) => ({
        x: rect.left - own.left,
        y: rect.top - own.top,
      })
      const parts: string[] = [
        `<rect width="${round(own.width)}" height="${round(own.height)}" rx="8" fill="#ffffff" stroke="${faint}"/>`,
      ]
      const header = panel.querySelector("header")
      if (header) {
        const line = round(header.getBoundingClientRect().bottom - own.top)
        parts.push(
          `<path d="M0 ${line}H${round(own.width)}" stroke="${faint}"/>`
        )
      }
      // Coloured marks, such as the dot of a channel.
      for (const mark of panel.querySelectorAll<HTMLElement>(
        "[style*='background-color']"
      )) {
        const rect = mark.getBoundingClientRect()
        const { x, y } = inside(rect)
        parts.push(
          `<rect x="${round(x)}" y="${round(y)}" width="${round(rect.width)}" height="${round(rect.height)}" rx="${round(Math.min(rect.width, rect.height) / 2)}" fill="${mark.style.backgroundColor}"/>`
        )
      }
      const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim()
        const holder = node.parentElement
        // What is pressed is not what is read, except a choice that shows what is chosen.
        if (
          !text ||
          !holder ||
          holder.closest("button:not([role=combobox]), [aria-hidden]")
        ) {
          continue
        }
        const range = document.createRange()
        range.selectNodeContents(node)
        const rect = range.getBoundingClientRect?.() ?? new DOMRect()
        const { x, y } = inside(rect)
        const style = getComputedStyle(holder)
        const fill = holder.closest(".text-warning")
          ? warning
          : holder.closest(".text-muted-foreground")
            ? muted
            : ink
        parts.push(
          `<text x="${round(x)}" y="${round(y + rect.height * 0.78)}" font-size="${parseFloat(style.fontSize) || 12}" font-weight="${style.fontWeight || 400}" fill="${fill}">${escaped(text)}</text>`
        )
      }
      return `<g transform="translate(${left} ${top})"><clipPath id="panel${k}"><rect width="${round(own.width)}" height="${round(own.height)}" rx="8"/></clipPath><g clip-path="url(#panel${k})">${parts.join("")}</g><rect width="${round(own.width)}" height="${round(own.height)}" rx="8" fill="none" stroke="#d0d5da"/></g>`
    })
    .join("")
}
