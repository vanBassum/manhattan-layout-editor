/** A trimmer with its wiper where it is set. */
export function TrimmerFigure({ percent }: { percent: number }) {
  const left = 40 + (percent / 100) * 120
  return (
    <svg viewBox="0 0 200 74" fill="none" aria-hidden className="w-full">
      <path d="M10 44H40M160 44H190" stroke="currentColor" strokeWidth={2} />
      <rect
        x={40}
        y={35}
        width={120}
        height={18}
        stroke="currentColor"
        strokeWidth={2}
      />
      <rect
        x={40}
        y={35}
        width={left - 40}
        height={18}
        className="fill-primary/25"
      />
      <path
        d={`M${left} 12V32m-4 -7l4 7l4 -7`}
        className="stroke-primary"
        strokeWidth={2}
      />
      <g fontSize={10} fill="currentColor" textAnchor="middle">
        <text x={24} y={68}>
          pin 1
        </text>
        <text x={176} y={68}>
          pin 3
        </text>
        <text x={left} y={9} className="fill-primary" fontWeight={600}>
          {percent} %
        </text>
      </g>
    </svg>
  )
}

/** The same curve with a point for every step: few are faster, many follow it better. */
export function StepFigure() {
  const height = (x: number) => 44 - 32 * Math.exp(-(((x - 45) / 18) ** 2))
  const curve = (count: number) =>
    Array.from({ length: count }, (_, k) => (90 * k) / (count - 1)).map(
      (x) => [x + 5, height(x)] as const
    )
  return (
    <div className="grid grid-cols-2 gap-3 text-center text-2xs text-muted-foreground">
      {(
        [
          ["Large step", 6],
          ["Small step", 19],
        ] as const
      ).map(([name, count]) => {
        const points = curve(count)
        return (
          <figure key={name}>
            <svg viewBox="0 0 100 50" aria-hidden className="w-full">
              <path
                d={`M${points.map((point) => point.join(" ")).join("L")}`}
                fill="none"
                className="stroke-primary"
                strokeWidth={1.5}
              />
              {points.map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r={2} className="fill-primary" />
              ))}
            </svg>
            <figcaption>{name}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

/** The look of a mark in a figure: lit when it is the setting that somebody is on. */
const ink = (isLit: boolean) =>
  isLit
    ? "stroke-primary fill-primary"
    : "stroke-muted-foreground/50 fill-muted-foreground/70"

/** A dashed level with its name at the left. */
function Level({
  y,
  name,
  lit,
}: {
  y: number
  name: string
  lit: string | null
}) {
  const isLit = lit === name
  return (
    <g className={ink(isLit)}>
      <path
        d={`M36 ${y}H236`}
        strokeDasharray="3 3"
        fill="none"
        strokeWidth={isLit ? 1.5 : 1}
      />
      <text
        x={33}
        y={y + 3}
        textAnchor="end"
        stroke="none"
        fontWeight={isLit ? 600 : 400}
      >
        {name}
      </text>
    </g>
  )
}

/** How long something takes: a bracket from one time to another, with its name over it. */
function Span({
  from,
  to,
  y,
  name,
  lit,
  isBelow = false,
}: {
  from: number
  to: number
  y: number
  name: string
  lit: string | null
  isBelow?: boolean
}) {
  const isLit = lit === name
  const end = isBelow ? -4 : 4
  return (
    <g className={ink(isLit)}>
      <path
        d={`M${from} ${y + end}V${y}H${to}V${y + end}`}
        fill="none"
        strokeWidth={isLit ? 1.5 : 1}
      />
      <text
        x={(from + to) / 2}
        y={isBelow ? y + 10 : y - 3}
        textAnchor="middle"
        stroke="none"
        fontWeight={isLit ? 600 : 400}
      >
        {name}
      </text>
    </g>
  )
}

/** How large something is: an arrow from one level to another, with its name under it. */
function Height({
  x,
  from,
  to,
  name,
  lit,
}: {
  x: number
  from: number
  to: number
  name: string
  lit: string | null
}) {
  const isLit = lit === name
  const way = to < from ? 1 : -1
  return (
    <g className={ink(isLit)}>
      <path
        d={`M${x} ${from}V${to}m-3 ${3 * way}l3 ${-3 * way}l3 ${3 * way}`}
        fill="none"
        strokeWidth={isLit ? 1.5 : 1}
      />
      <text
        x={x}
        y={Math.max(from, to) + 10}
        textAnchor="middle"
        stroke="none"
        fontWeight={isLit ? 600 : 400}
      >
        {name}
      </text>
    </g>
  )
}

const pulseParts = [
  "Low",
  "High",
  "Rise",
  "Fall",
  "Width",
  "Period",
  "Duty cycle",
]

/**
 * A signal with what each of its settings is. Which signal follows what somebody is on: a sine, unless it is a
 * setting of a pulse, a triangle or a step.
 */
export function SignalFigure({ lit }: { lit: string | null }) {
  const shape =
    lit === "Rising"
      ? "triangle"
      : lit === "From" || lit === "To"
        ? "step"
        : lit && pulseParts.includes(lit)
          ? lit === "Duty cycle"
            ? "square"
            : "pulse"
          : "sine"
  const curve = "stroke-foreground"
  return (
    <svg viewBox="0 0 240 112" aria-hidden className="w-full text-[8px]">
      {shape === "sine" && (
        <>
          <path
            d={`M36 39H66${Array.from({ length: 81 }, (_, k) => `L${66 + k * 2} ${52 - 26 * Math.sin((k * 2 * Math.PI) / 40 + Math.PI / 6)}`).join("")}`}
            fill="none"
            className={curve}
            strokeWidth={1.5}
          />
          <Level y={52} name="Offset" lit={lit} />
          <Height x={119} from={52} to={78} name="Amplitude" lit={lit} />
          <Span from={146} to={226} y={10} name="Frequency" lit={lit} />
          <Span from={36} to={66} y={84} name="Delay" lit={lit} isBelow />
          <g className={ink(lit === "Phase")}>
            <circle cx={66} cy={39} r={2.5} stroke="none" />
            <text
              x={70}
              y={46}
              stroke="none"
              fontWeight={lit === "Phase" ? 600 : 400}
            >
              Phase
            </text>
          </g>
        </>
      )}
      {(shape === "pulse" || shape === "square") && (
        <>
          <path
            d="M36 78H70L78 26H110L118 78H150L158 26H190L198 78H230L236 46"
            fill="none"
            className={curve}
            strokeWidth={1.5}
          />
          <Level y={78} name="Low" lit={lit} />
          <Level y={26} name="High" lit={lit} />
          <Span from={70} to={78} y={92} name="Rise" lit={lit} isBelow />
          <Span from={110} to={118} y={92} name="Fall" lit={lit} isBelow />
          <Span
            from={78}
            to={110}
            y={18}
            name={shape === "square" ? "Duty cycle" : "Width"}
            lit={lit}
          />
          <Span
            from={150}
            to={230}
            y={18}
            name={shape === "square" ? "Frequency" : "Period"}
            lit={lit}
          />
          <Span from={36} to={70} y={92} name="Delay" lit={lit} isBelow />
        </>
      )}
      {shape === "triangle" && (
        <>
          <path
            d="M36 78H56L96 26L116 78L156 26L176 78L216 26L226 52"
            fill="none"
            className={curve}
            strokeWidth={1.5}
          />
          <Level y={78} name="Low" lit={lit} />
          <Level y={26} name="High" lit={lit} />
          <Span from={56} to={96} y={18} name="Rising" lit={lit} />
          <Span from={56} to={116} y={92} name="Frequency" lit={lit} isBelow />
        </>
      )}
      {shape === "step" && (
        <>
          <path
            d="M36 78H96L116 26H236"
            fill="none"
            className={curve}
            strokeWidth={1.5}
          />
          <Level y={78} name="From" lit={lit} />
          <Level y={26} name="To" lit={lit} />
          <Span from={96} to={116} y={92} name="Rise" lit={lit} isBelow />
          <Span from={36} to={96} y={100} name="Delay" lit={lit} isBelow />
        </>
      )}
    </svg>
  )
}

/** What is calculated: always from 0, with steps that are at most Max step apart. */
export function TimeFigure({ lit }: { lit: string | null }) {
  const at = (x: number) =>
    52 - 22 * Math.sin((x - 20) / 14) * Math.exp(-(x - 20) / 160)
  const steps = [
    20, 28, 34, 38, 41, 44, 47, 50, 54, 60, 68, 78, 90, 102, 114, 126, 138, 150,
    162, 174, 186, 198, 210, 222,
  ]
  return (
    <svg viewBox="0 0 240 112" aria-hidden className="w-full text-[8px]">
      <path d="M20 92H236" className="stroke-border" />
      <rect
        x={20}
        y={14}
        width={60}
        height={70}
        className="fill-muted-foreground/10"
      />
      <path
        d={`M${steps.map((x) => `${x} ${at(x)}`).join("L")}`}
        fill="none"
        className="stroke-foreground"
        strokeWidth={1.5}
      />
      {steps.map((x) => (
        <circle key={x} cx={x} cy={at(x)} r={1.5} className="fill-foreground" />
      ))}
      <Span from={20} to={80} y={100} name="Start" lit={lit} isBelow />
      <Span from={20} to={222} y={8} name="Stop" lit={lit} />
      <Span from={150} to={162} y={84} name="Max step" lit={lit} isBelow />
      <text x={22} y={22} className="fill-muted-foreground/70 text-[7px]">
        not shown
      </text>
    </svg>
  )
}
