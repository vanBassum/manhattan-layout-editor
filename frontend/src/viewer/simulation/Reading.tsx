/** A measured value. An old one is never shown: its place stays, until there is a new one. */
export function Reading({ text, isFresh }: { text: string; isFresh: boolean }) {
  return isFresh ? (
    <span className="whitespace-nowrap tabular-nums">{text}</span>
  ) : (
    <span className="text-muted-foreground">…</span>
  )
}
