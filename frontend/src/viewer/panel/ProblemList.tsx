import type { Schemas } from "@/api/client"
import { Section } from "@/viewer/panel/Section"

type Status = Schemas["DesignStatus"]

export const countProblems = (status: Status) =>
  status.schematicProblems.length +
  status.boardProblems.length +
  status.pinsToUpdate.length

export function ProblemList({ status }: { status: Status }) {
  if (countProblems(status) === 0) {
    return <p className="px-1.5 text-muted-foreground">No problems.</p>
  }
  return (
    <>
      <Problems title="Schematic" problems={status.schematicProblems} />
      <Problems title="Board" problems={status.boardProblems} />
      {status.pinsToUpdate.length > 0 && (
        <Section title="Connected differently on the board">
          <p className="px-1.5">{status.pinsToUpdate.join(", ")}</p>
        </Section>
      )}
    </>
  )
}

function Problems({ title, problems }: { title: string; problems: string[] }) {
  return (
    problems.length > 0 && (
      <Section title={title}>
        <ul className="space-y-1 px-1.5">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      </Section>
    )
  )
}
