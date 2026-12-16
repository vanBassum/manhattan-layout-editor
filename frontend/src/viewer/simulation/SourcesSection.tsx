import { Plus, X } from "lucide-react"

import { IconButton } from "@/components/IconButton"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field } from "@/viewer/panel/Field"
import { PanelSection } from "@/viewer/panel/PanelSection"
import { isTried, type BenchProps } from "@/viewer/simulation/bench"
import { NumberField } from "@/viewer/simulation/NumberField"

/** The voltages on the circuit, from outside. */
export function SourcesSection({ bench, tried, onChange }: BenchProps) {
  const set = (net: string, volts: number | null) =>
    void onChange?.({ type: "set_source", net, volts })
  const missing = bench.missing.filter(({ kind }) => kind === "source")

  return (
    <PanelSection id="sources" title="Sources">
      {bench.sources.map(({ net, volts }) => (
        <Field key={net} name={net}>
          <div className="flex items-center gap-1 py-0.5">
            <NumberField
              label={`Voltage of ${net}`}
              value={volts}
              unit="V"
              isTried={isTried(tried, { type: "set_source", net, volts })}
              onSave={onChange && ((value) => set(net, value))}
            />
            <IconButton
              label={`Remove the source on ${net}`}
              size="icon-sm"
              className="ml-auto text-muted-foreground"
              disabled={!onChange}
              onClick={() => set(net, null)}
            >
              <X />
            </IconButton>
          </div>
        </Field>
      ))}
      {missing.map(({ subject, message }) => (
        <div key={message} className="flex items-center gap-2 py-1">
          <p className="flex-1 text-destructive">{message}</p>
          {subject !== null && bench.freeNets.includes(subject) && (
            <Button
              size="sm"
              variant="outline"
              disabled={!onChange}
              onClick={() => set(subject, 0)}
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
                disabled={!onChange}
                className="-ml-2 text-muted-foreground"
              >
                <Plus />
                Add a source
              </Button>
            }
          />
          <DropdownMenuContent className="w-40">
            {bench.freeNets.map((net) => (
              <DropdownMenuItem key={net} onClick={() => set(net, 0)}>
                {net}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </PanelSection>
  )
}
