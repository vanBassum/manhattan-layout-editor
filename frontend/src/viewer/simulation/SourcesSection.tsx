import { Plus, X } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Choice } from "@/drafts/Choice"
import { isBlocked } from "@/drafts/useDraft"
import { partsOf } from "@/viewer/edits"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import {
  overrideOf,
  setterOf,
  type BenchProps,
} from "@/viewer/simulation/bench"
import { sourcesHelp } from "@/viewer/simulation/help"
import { NumberField } from "@/viewer/simulation/NumberField"
import { Overridden } from "@/components/Overridden"

interface Props extends BenchProps {
  /** The signal that one of them has too, in the analysis that shows. */
  signal?: { net: string; text: string } | null
}

/** The direct voltages on the circuit, from outside. */
export function SourcesSection({ signal, ...props }: Props) {
  const { bench, draft } = props
  const change = setterOf(props)
  const set =
    change &&
    ((net: string, volts: number | null) =>
      change({ type: "set_source", net, volts }))
  const missing = bench.missing.filter(({ kind }) => kind === "source")

  // Somebody else took the source away that was changed here.
  const withoutSource = (draft?.pending ?? []).filter((pending) => {
    const { edit } = pending.change
    return (
      isBlocked(pending) &&
      edit.type === "set_source" &&
      !bench.sources.some(({ net }) => net === edit.net)
    )
  })

  return (
    <PanelSection id="sources" title="DC sources" help={sourcesHelp}>
      {bench.sources.map(({ net, volts }) => {
        const pending = draft?.pendingOf({ type: "set_source", net, volts })
        const edit = pending?.change.edit
        return (
          <Field key={net} name={net}>
            <Overridden
              by={overrideOf(props, { type: "set_source", net, volts })}
            >
              <div className="flex items-center gap-1">
                <NumberField
                  label={`Voltage of ${net}`}
                  value={edit?.type === "set_source" ? edit.volts : volts}
                  unit="V"
                  isUnsaved={edit !== undefined}
                  onSet={set && ((value) => set(net, value))}
                />
                <IconButton
                  label={`Remove the source on ${net}`}
                  size="icon-sm"
                  className="ml-auto text-muted-foreground"
                  disabled={!set}
                  onClick={() => set?.(net, null)}
                >
                  <X />
                </IconButton>
              </div>
            </Overridden>
            {signal?.net === net && (
              <p className="text-xs text-muted-foreground">
                + {signal.text} AC, see AC signal
              </p>
            )}
            <Choice pending={pending} draft={draft} />
          </Field>
        )
      })}
      {withoutSource.map((pending) => {
        const [net] = partsOf(pending.change.edit)
        return (
          <Field key={net} name={net}>
            <Choice pending={pending} draft={draft} />
          </Field>
        )
      })}
      {missing.map(({ subject, message }) => (
        <div key={message} className="flex items-center gap-2 py-1">
          <p className="flex-1 text-destructive">{message}</p>
          {subject !== null && bench.freeNets.includes(subject) && (
            <Button
              size="sm"
              variant="outline"
              disabled={!set}
              onClick={() => set?.(subject, 0)}
            >
              Put 0 V on {subject}
            </Button>
          )}
        </div>
      ))}
      {bench.freeNets.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                disabled={!set}
                className="-ml-2 text-muted-foreground"
              >
                <Plus />
                Add a source
              </Button>
            }
          />
          <DropdownMenuContent className="w-40">
            {bench.freeNets.map((net) => (
              <DropdownMenuItem key={net} onClick={() => set?.(net, 0)}>
                {net}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </PanelSection>
  )
}
