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
    <div className="grid grid-cols-2 gap-3 text-center text-[11px] text-muted-foreground">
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
