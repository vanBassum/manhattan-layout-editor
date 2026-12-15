import { useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { boundsOf } from '../../model/geometry'
import { CELL_HEIGHT, CELL_WIDTH, labelDirection, placedParts, pointKey, SCHEMATIC_GRID, type SchematicNets } from '../../model/schematic'
import type { BuiltNetlist, Point, Rect, Schematic, Wire } from '../../model/types'
import { isGroundNet } from '../../model/netlist'
import { wireCurrents, type Injection, type WirePiece } from '../../model/wireCurrents'
import type { OperatingPoint } from '../../simulation/spiceNetlist'
import { pinCurrents, probePart } from '../../simulation/probe'
import { layerClasses, layerOpacities, type SchematicLayers } from '../layers'
import { formatQuantity } from '../quantity'
import { CLICK_TOLERANCE_PX, gridPitch, gridPitches, pannedView, useViewport, ViewportGrid, type PanDrag } from '../viewport'
import { HoverReadings, ProbePopup, popupPlace, type Readings } from './ProbeOverlay'
import { labelBox, overlaps, partBodyBox, partTextBox, partTextPlaces, wireBox } from './partText'
import { LabelMark, SchematicPart } from './SchematicDrawing'

// The operating point drawn on the schematic, which cannot be edited here: each net's voltage beside
// it and the current along its wires. Resting the pointer on a wire or part shows its readings, a
// click keeps them open in a window; dragging pans, the wheel zooms.

/** What can be read: a wire, for its net, or a part. */
type Item = { kind: 'wire'; index: number } | { kind: 'part'; ref: string }

/** A press: it pans once it moves; ended where it started on a wire or part, it opens that one's readings. */
type Press = PanDrag & { item: Item | undefined; moved: boolean }

/** Half the size of the cross on a pin left unconnected on purpose, in mm. */
const NO_CONNECT_HALF = 0.8

/** Below this no arrow is drawn on a wire: nothing worth showing flows. */
const LEAST_AMPS = 1e-9

/** Less than this from 0 V a net shows no voltage: it is ground, as far as reading it goes. */
const LEAST_VOLTS = 1e-9

interface Props {
  /** As built, with the nets the schematic gives. */
  netlist: BuiltNetlist
  schematic: Schematic
  nets: SchematicNets
  layers: SchematicLayers
  gridLinesPerMajor: number
  /** The operating point to draw; missing before one ran. */
  point: OperatingPoint | undefined
  /** Whether each net's voltage and the current along every wire are drawn; the pointer shows them anyway. */
  show: { volts: boolean; amps: boolean }
  fitRequest: number
}

export function OperatingPointView({ netlist, schematic, nets, layers, gridLinesPerMajor, point, show, fitRequest }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const pressRef = useRef<Press | null>(null)
  const [hover, setHover] = useState<{ item: Item; at: Point } | null>(null)
  const [opened, setOpened] = useState<{ item: Item; at: Point } | null>(null)
  const { view, setView, size } = useViewport(svgRef, fitRequest, () =>
    boundsOf(schematic.placements.map((p) => ({ x: p.x - CELL_WIDTH / 2, y: p.y - CELL_HEIGHT / 2, w: CELL_WIDTH, h: CELL_HEIGHT }))),
  )
  const parts = useMemo(() => placedParts(schematic.placements, netlist), [schematic.placements, netlist])
  const textPlaces = useMemo(() => partTextPlaces(parts, schematic.wires, schematic.labels), [parts, schematic.wires, schematic.labels])

  // Per net, the current along each piece of its wires.
  const currents = useMemo(() => (point ? netCurrents(schematic, nets, parts, point) : new Map<string, WirePiece[]>()), [schematic, nets, parts, point])

  const pointerInView = (e: { clientX: number; clientY: number }): Point => {
    const box = svgRef.current!.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  /** What there is to read on a wire or part; nothing for a wire on no net the operating point knows. */
  const readingsOf = (item: Item): Readings | undefined => {
    if (!point) return undefined
    if (item.kind === 'wire') {
      const net = nets.wireNets[item.index]
      const volts = net ? point.volts.get(net) : undefined
      return volts === undefined ? undefined : { title: net, rows: [{ name: 'V', value: volts, unit: 'V' }] }
    }
    const part = parts.find((p) => p.placement.ref === item.ref)
    return part && { title: `${item.ref} – ${part.component.value}`, rows: probePart(part.component, point) ?? [] }
  }

  const hoverOver = (item: Item) => ({
    onPointerEnter: (e: ReactPointerEvent) => point && !pressRef.current && setHover({ item, at: pointerInView(e) }),
    onPointerLeave: () => setHover(null),
  })
  const pressOn = (item: Item) => ({
    onPointerDown: () => {
      if (pressRef.current) pressRef.current.item = item
    },
  })

  // ---------- Pointer input: every press pans; a click on a wire or part opens its readings ----------

  const onPointerDownCapture = (e: ReactPointerEvent) => {
    setHover(null)
    pressRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, view, item: undefined, moved: false }
    svgRef.current!.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const press = pressRef.current
    if (!press) {
      // The readings follow the pointer.
      const at = pointerInView(e)
      setHover((h) => (h ? { ...h, at } : h))
      return
    }
    if (!press.moved && Math.hypot(e.clientX - press.startX, e.clientY - press.startY) <= CLICK_TOLERANCE_PX) return
    press.moved = true
    setView(pannedView(press, e))
  }
  const onPointerUp = (e: ReactPointerEvent) => {
    const press = pressRef.current
    pressRef.current = null
    svgRef.current!.releasePointerCapture(e.pointerId)
    if (!press || press.moved || e.button !== 0 || !press.item) return
    if (readingsOf(press.item)) setOpened({ item: press.item, at: popupPlace(pointerInView(e), size) })
  }

  // ---------- Drawing ----------

  const px = 1 / view.scale
  const pitch = gridPitch(view.scale, gridPitches(SCHEMATIC_GRID, gridLinesPerMajor))
  const hoveredNet = hover?.item.kind === 'wire' ? nets.wireNets[hover.item.index] : undefined
  // Without the currents shown, those of the net under the pointer still are.
  const ampsShown = [...currents].filter(([net]) => show.amps || net === hoveredNet)
  const { volts, amps } = placeTexts({ schematic, nets, parts, textPlaces }, point, show.volts, ampsShown, px)
  const hoverReadings = hover ? readingsOf(hover.item) : undefined
  const openedReadings = opened ? readingsOf(opened.item) : undefined
  return (
    <div className="schematic-view">
      <svg
        ref={svgRef}
        className={['schematic', 'operating-point', ...layerClasses(layers, { dimFaint: false })].join(' ')}
        style={layerOpacities(layers)}
        onPointerDownCapture={onPointerDownCapture}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${view.ox} ${view.oy}) scale(${view.scale})`}>
          <ViewportGrid view={view} size={size} pitch={pitch} linesPerMajor={gridLinesPerMajor} axes={false} />
          {schematic.wires.map((w, k) => (
            <g
              key={k}
              className={hoveredNet !== undefined && nets.wireNets[k] === hoveredNet ? 'sch-wire-item net-hover' : 'sch-wire-item'}
              {...pressOn({ kind: 'wire', index: k })}
              {...hoverOver({ kind: 'wire', index: k })}
            >
              <line className="sch-wire-hit" x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} strokeWidth={8 * px} />
              <line className="sch-wire" x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
            </g>
          ))}
          {parts.map(({ component, placement, pins }) => (
            <g key={placement.ref} {...hoverOver({ kind: 'part', ref: placement.ref })}>
              <SchematicPart
                component={component}
                placement={placement}
                pins={pins}
                textAt={textPlaces.get(placement.ref)!}
                selected={hover?.item.kind === 'part' && hover.item.ref === placement.ref}
                // The readings replace the browser's own tooltip.
                showTitle={!point}
                {...pressOn({ kind: 'part', ref: placement.ref })}
                onTextPointerDown={() => {}}
              />
            </g>
          ))}
          {parts.flatMap(({ component, placement, pins }) =>
            pins.flatMap((end, k) =>
              placement.noConnects?.includes(component.pins[k].number)
                ? [
                    <path
                      key={`nc ${placement.ref}.${component.pins[k].number}`}
                      className="sch-no-connect"
                      d={`M${end.x - NO_CONNECT_HALF} ${end.y - NO_CONNECT_HALF}L${end.x + NO_CONNECT_HALF} ${end.y + NO_CONNECT_HALF}M${end.x - NO_CONNECT_HALF} ${end.y + NO_CONNECT_HALF}L${end.x + NO_CONNECT_HALF} ${end.y - NO_CONNECT_HALF}`}
                    />,
                  ]
                : [],
            ),
          )}
          {nets.junctions.map((p) => (
            <circle key={pointKey(p)} className="sch-junction" cx={p.x} cy={p.y} r={0.55} />
          ))}
          {schematic.labels.map((label, k) => (
            <LabelMark
              key={k}
              label={label}
              direction={labelDirection(label, parts, schematic.wires)}
              className="sch-label"
              onPointerDown={() => {}}
              onDoubleClick={() => {}}
            />
          ))}
          {ampsShown.flatMap(([net, pieces]) => pieces.map((piece, k) => <CurrentArrow key={`${net} ${k}`} piece={piece} px={px} />))}
          {[...volts, ...amps].map((text, k) => (
            <PlacedText key={k} text={text} px={px} />
          ))}
        </g>
      </svg>
      {!point && <p className="operating-point-empty">Press Run to see the operating point on the schematic.</p>}
      {parts.length === 0 && <p className="schematic-empty">Import a netlist to see its schematic.</p>}
      {hover && hoverReadings && <HoverReadings {...hoverReadings} at={hover.at} viewWidth={size.width} />}
      {opened && openedReadings && (
        <ProbePopup {...openedReadings} at={opened.at} onMove={(at) => setOpened({ ...opened, at })} onClose={() => setOpened(null)} />
      )}
    </div>
  )
}

/**
 * Per net, the current along each piece of its wires, worked out from what flows out of the pins on
 * it. The net's labels of one name are one point; what its sources deliver enters there, and on a
 * ground net, where the sources' current returns, what leaves there is unknown.
 */
function netCurrents(schematic: Schematic, nets: SchematicNets, parts: ReturnType<typeof placedParts>, point: OperatingPoint): Map<string, WirePiece[]> {
  const byNet = new Map<string, number[]>()
  schematic.wires.forEach((_, k) => {
    const net = nets.wireNets[k]
    if (net) byNet.set(net, [...(byNet.get(net) ?? []), k])
  })
  const amps = new Map(parts.map(({ component }) => [component.ref, pinCurrents(component, point)]))
  const result = new Map<string, WirePiece[]>()
  for (const [net, wires] of byNet) {
    const labels = schematic.labels.filter((l) => l.name === net)
    const injections: Injection[] = parts.flatMap(({ component, pins }) =>
      pins.flatMap((at, k) => (component.pins[k].net === net ? [{ at, amps: amps.get(component.ref)![k] }] : [])),
    )
    for (const [k, label] of labels.entries()) {
      injections.push({ at: label, amps: k > 0 ? 0 : isGroundNet(net) ? undefined : (point.sourceAmps.get(net) ?? 0) })
    }
    const pieces = wireCurrents(
      wires.map((k) => schematic.wires[k]),
      injections,
      labels.length > 1 ? [labels] : [],
    )
    result.set(
      net,
      pieces.map((piece) => ({ ...piece, wire: wires[piece.wire] })),
    )
  }
  return result
}

/** A value written beside a wire: where its anchor is, and which way the text runs from it. */
interface Placed {
  className: string
  text: string
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  baseline: 'auto' | 'hanging' | 'middle'
}

/** The text size, in mm: a fixed size on screen, but never smaller than a part's own text when zoomed in. */
const fontSizeOf = (px: number) => Math.max(1.4, 11 * px)

/** Roughly the box a placed text covers, in mm. */
function boxOf(t: Placed, px: number): Rect {
  const size = fontSizeOf(px)
  const w = t.text.length * size * 0.6
  const h = size * 1.1
  const x = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2
  const y = t.baseline === 'auto' ? t.y - h : t.baseline === 'hanging' ? t.y : t.y - h / 2
  return { x, y, w, h }
}

const isHorizontal = (from: Point, to: Point) => Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
const lengthOf = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y)
const middleOf = (from: Point, to: Point) => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })
const ends = (w: Wire): [Point, Point] => [
  { x: w.x1, y: w.y1 },
  { x: w.x2, y: w.y2 },
]

/** How far a value is written from its wire, in mm. */
const gapOf = (px: number) => Math.max(1, 9 * px) * 0.9

/** Half the size of the arrow on a wire, in mm, as CurrentArrow draws it. */
const arrowHalfOf = (px: number) => Math.max(1, 9 * px) * 0.6

/** Where along a wire a value is tried: its middle first, then towards either end. */
const ALONG = [0.5, 0.3, 0.7]

/** The spots beside a wire for `text`: along it, on the side it prefers first, then on the other side. */
function spotsBeside(from: Point, to: Point, text: Omit<Placed, 'x' | 'y' | 'anchor' | 'baseline'>, prefer: 'low' | 'high', gap: number): Placed[] {
  const horizontal = isHorizontal(from, to)
  // Below or left of the wire is "low"; above or right is "high".
  const sides = prefer === 'low' ? [-1, 1] : [1, -1]
  return sides.flatMap((side) =>
    ALONG.map((t): Placed => {
      const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
      if (horizontal) return { ...text, x: at.x, y: at.y - side * gap, anchor: 'middle', baseline: side > 0 ? 'auto' : 'hanging' }
      return { ...text, x: at.x + side * gap, y: at.y, anchor: side > 0 ? 'start' : 'end', baseline: 'middle' }
    }),
  )
}

/** Whether a value written along a wire stays between its ends, so it reads as that wire's. */
function alongWithin(box: Rect, from: Point, to: Point): boolean {
  if (isHorizontal(from, to)) return box.x >= Math.min(from.x, to.x) && box.x + box.w <= Math.max(from.x, to.x)
  return box.y >= Math.min(from.y, to.y) && box.y + box.h <= Math.max(from.y, to.y)
}

/** What the values are placed around: the schematic as drawn, with each part's text where it is drawn. */
interface Drawing {
  schematic: Schematic
  nets: SchematicNets
  parts: ReturnType<typeof placedParts>
  textPlaces: Map<string, Point>
}

/**
 * Where the values go, so that none covers a part, its text, a net label, a wire, an arrow or another
 * value: first each net's voltage, below or left of one of its wires, the longest that has room; then
 * the current along a wire, above or right of the longest piece that carries it, between its ends.
 * A value with no room anywhere is left out: the pointer shows it.
 */
function placeTexts(
  { schematic, nets, parts, textPlaces }: Drawing,
  point: OperatingPoint | undefined,
  showVolts: boolean,
  currents: [string, WirePiece[]][],
  px: number,
): { volts: Placed[]; amps: Placed[] } {
  const arrowHalf = arrowHalfOf(px)
  const taken: Rect[] = [
    ...parts.map(({ component, placement }) => partBodyBox(component, placement)),
    ...parts.map(({ component, placement }) => partTextBox(textPlaces.get(placement.ref)!, component)),
    ...schematic.labels.map((label) => labelBox(label, labelDirection(label, parts, schematic.wires))),
    ...schematic.wires.map(wireBox),
    ...currents.flatMap(([, pieces]) =>
      pieces.flatMap((piece) => {
        if (piece.amps === undefined || Math.abs(piece.amps) < LEAST_AMPS) return []
        const mid = middleOf(piece.from, piece.to)
        return [{ x: mid.x - arrowHalf, y: mid.y - arrowHalf, w: 2 * arrowHalf, h: 2 * arrowHalf }]
      }),
    ),
  ]
  const gap = gapOf(px)
  /** Takes the first spot that fits and covers nothing placed before it. */
  const place = (spots: { text: Placed; fits: (box: Rect) => boolean }[]): Placed | undefined => {
    for (const { text, fits } of spots) {
      const box = boxOf(text, px)
      if (!fits(box) || taken.some((t) => overlaps(t, box))) continue
      taken.push(box)
      return text
    }
    return undefined
  }

  const volts: Placed[] = []
  if (point && showVolts) {
    const byNet = new Map<string, Wire[]>()
    schematic.wires.forEach((w, k) => {
      const net = nets.wireNets[k]
      if (net) byNet.set(net, [...(byNet.get(net) ?? []), w])
    })
    for (const [net, wires] of byNet) {
      const value = point.volts.get(net)
      if (value === undefined || isGroundNet(net) || Math.abs(value) < LEAST_VOLTS) continue
      const text = { className: 'sch-volts', text: formatQuantity(value, 'V') }
      const spots = wires
        .map((w) => ends(w))
        .sort((a, b) => lengthOf(...b) - lengthOf(...a))
        // Beside the wire a voltage needs no more room than the wire's own length: any net reads the same.
        .flatMap(([from, to]) => spotsBeside(from, to, text, 'low', gap).map((spot) => ({ text: spot, fits: () => true })))
      const found = place(spots)
      if (found) volts.push(found)
    }
  }

  const amps: Placed[] = []
  for (const [, pieces] of currents) {
    // Pieces that carry one current, of one net, get its amount once.
    const groups: WirePiece[][] = []
    const same = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) <= 1e-3 * Math.max(Math.abs(a), Math.abs(b))
    for (const piece of pieces) {
      if (piece.amps === undefined || Math.abs(piece.amps) < LEAST_AMPS) continue
      const group = groups.find((g) => same(g[0].amps!, piece.amps!))
      if (group) group.push(piece)
      else groups.push([piece])
    }
    for (const group of groups) {
      const text = { className: 'sch-amps', text: formatQuantity(Math.abs(group[0].amps!), 'A') }
      const spots = [...group]
        .sort((a, b) => lengthOf(b.from, b.to) - lengthOf(a.from, a.to))
        .flatMap((piece) =>
          spotsBeside(piece.from, piece.to, text, 'high', gap).map((spot) => ({ text: spot, fits: (box: Rect) => alongWithin(box, piece.from, piece.to) })),
        )
      const found = place(spots)
      if (found) amps.push(found)
    }
  }
  return { volts, amps }
}

/** A value beside a wire, with a halo of the background so it reads over the grid. */
function PlacedText({ text, px }: { text: Placed; px: number }) {
  return (
    <text
      className={text.className}
      x={text.x}
      y={text.y}
      fontSize={fontSizeOf(px)}
      textAnchor={text.anchor}
      dominantBaseline={text.baseline}
      strokeWidth={3 * px}
      pointerEvents="none"
    >
      {text.text}
    </text>
  )
}

/** An arrow on a piece of wire, pointing the way its current flows. */
function CurrentArrow({ piece, px }: { piece: WirePiece; px: number }) {
  if (piece.amps === undefined || Math.abs(piece.amps) < LEAST_AMPS) return null
  const [from, to] = piece.amps > 0 ? [piece.from, piece.to] : [piece.to, piece.from]
  const length = lengthOf(from, to)
  if (length === 0) return null
  const ux = (to.x - from.x) / length
  const uy = (to.y - from.y) / length
  const mid = middleOf(from, to)
  const size = Math.max(1, 9 * px)
  const tip = { x: mid.x + ux * size * 0.6, y: mid.y + uy * size * 0.6 }
  const back = { x: mid.x - ux * size * 0.6, y: mid.y - uy * size * 0.6 }
  const wing = size * 0.5
  const points = [tip, { x: back.x - uy * wing, y: back.y + ux * wing }, { x: back.x + uy * wing, y: back.y - ux * wing }]
  return <polygon className="sch-current" points={points.map((p) => `${p.x},${p.y}`).join(' ')} pointerEvents="none" />
}
