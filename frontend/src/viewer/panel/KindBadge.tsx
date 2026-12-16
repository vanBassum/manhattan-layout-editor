import { cn } from "cn"

/** The colours of the kinds there are most of. */
const colors: Record<string, string> = {
  R: "bg-[#a0662f]",
  C: "bg-[#3b5bdb]",
  Q: "bg-[#343a40] dark:bg-[#5c636b]",
  D: "bg-[#d9480f]",
  U: "bg-[#2b8a3e]",
}

/** The letter that a reference starts with: that tells at a glance what kind of part it is. */
export function KindBadge({
  reference,
  className,
}: {
  reference: string
  className?: string
}) {
  const letter = reference.charAt(0).toUpperCase()
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-[18px] w-[22px] shrink-0 items-center justify-center rounded text-[10px] font-bold text-white",
        colors[letter] ?? "bg-[#6b747d]",
        className
      )}
    >
      {letter}
    </span>
  )
}
