import { SelectMenu } from "@/components/SelectMenu"

interface Props {
  /** The instrument the ends are of, such as V1. */
  name: string
  positive: string
  negative: string
  /** What its ends can be connected to. */
  terminals: string[]
  /** Null when it cannot be changed. */
  onChange: ((ends: { positive?: string; negative?: string }) => void) | null
}

/**
 * The + and − of an instrument on one row, each on a terminal of the schematic but not on the same one: choosing the
 * terminal of the other end swaps them, and the list says so.
 */
export function TerminalPair({
  name,
  positive,
  negative,
  terminals,
  onChange,
}: Props) {
  const end = (sign: string, which: "positive" | "negative") => {
    const [value, other] =
      which === "positive" ? [positive, negative] : [negative, positive]
    return (
      <>
        <span className="text-muted-foreground">{sign}</span>
        <div className="min-w-0 flex-1">
          <SelectMenu
            label={`${which === "positive" ? "Positive" : "Negative"} of ${name}`}
            value={value}
            options={terminals.map((terminal) => ({
              value: terminal,
              name: terminal,
              hint: terminal === other ? "Swaps + and −" : undefined,
            }))}
            onChange={
              onChange &&
              ((terminal) =>
                onChange(
                  // On the other end's terminal, the two ends change places.
                  terminal === other
                    ? { positive: negative, negative: positive }
                    : { [which]: terminal }
                ))
            }
          />
        </div>
      </>
    )
  }
  return (
    <div className="flex items-center gap-1.5">
      {end("+", "positive")}
      {end("−", "negative")}
    </div>
  )
}
