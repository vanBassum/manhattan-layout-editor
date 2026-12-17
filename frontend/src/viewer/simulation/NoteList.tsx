import { cn } from "cn"

import type { Note } from "@/viewer/simulation/notes"

/** More does not read at a glance. */
const maxNotes = 4

const Line = ({ text, traces }: Pick<Note, "text" | "traces">) => (
  <>
    {traces && <strong className="font-medium">{traces}: </strong>}
    {text}
  </>
)

/** What to know before reading the curves. */
export function NoteList({ notes }: { notes: Note[] }) {
  return notes.length === 0 ? null : (
    <ul
      aria-label="Notes"
      className="shrink-0 border-b px-3 py-1.5 text-[13px] text-warning"
    >
      {notes.slice(0, maxNotes).map((note) => (
        <li
          key={note.text}
          className={cn(note.isFailure && "text-destructive")}
        >
          {note.alike.length === 0 ? (
            <Line {...note} />
          ) : (
            <details>
              <summary className="w-fit cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                <Line {...note} />{" "}
                <span className="underline underline-offset-2">
                  {note.alike.length} more like this
                </span>
              </summary>
              <ul className="max-h-32 overflow-y-auto pl-4">
                {note.alike.map((other) => (
                  <li key={other.text}>
                    <Line {...other} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
      {notes.length > maxNotes && <li>{notes.length - maxNotes} more</li>}
    </ul>
  )
}
