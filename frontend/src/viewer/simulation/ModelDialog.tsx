import { useMutation } from "@tanstack/react-query"
import { useState, type SubmitEvent } from "react"
import { useParams } from "react-router"

import { useApi } from "@/api/ApiContext"
import type { Schemas } from "@/api/client"
import { DialogField } from "@/components/DialogField"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { reviewChanges } from "@/drafts/useDraft"
import type { CircuitEdit } from "@/viewer/edits"
import type { BenchProps } from "@/viewer/simulation/bench"

interface Props extends BenchProps {
  /** Of the parts that the model is for. */
  value: string
  onClose: () => void
}

/** The SPICE model of a kind of transistor or diode, to see and to replace. */
export function ModelDialog({ value, bench, draft, onClose }: Props) {
  const model = bench.models.find((other) => other.value === value)
  const [text, setText] = useState(model ? textOf(model) : "")
  const [origin, setOrigin] = useState(model?.origin ?? "")
  const api = useApi()
  const id = useParams().projectId!
  const { version } = bench

  // A text that is no model stays here, to be corrected.
  const setting = useMutation({
    mutationFn: async (edit: CircuitEdit) => {
      const change = { edit, madeOn: version }
      const [{ problem }] = await reviewChanges(api, id, version, [change])
      if (problem) {
        throw new Error(problem)
      }
      draft?.set(version, edit)
      onClose()
    },
  })
  function submit(event: SubmitEvent) {
    event.preventDefault()
    setting.mutate({ type: "set_model", value, text, origin })
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Model of {value}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <DialogField label="Model">
            <textarea
              placeholder={`.model ${value} NPN(IS=… BF=…)`}
              rows={9}
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="w-full resize-y rounded-md border border-input bg-input/20 px-2 py-1 font-mono text-xs/relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 dark:bg-input/30"
            />
          </DialogField>
          <DialogField label="Where it comes from">
            <Input
              placeholder="A library or a datasheet"
              value={origin}
              onChange={(event) => setOrigin(event.target.value)}
            />
          </DialogField>
          {model && model.unused.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Not used by the simulator: {model.unused.join(", ")}
            </p>
          )}
          {setting.error && (
            <p role="alert" className="text-destructive">
              {setting.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            {model && (
              <Button
                variant="destructive"
                className="mr-auto"
                disabled={!draft}
                onClick={() =>
                  setting.mutate({ type: "set_model", value, text: null })
                }
              >
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!draft || setting.isPending}>
              Set
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The model as it would be in a library. */
function textOf({ name, kind, parameters }: Schemas["BenchModel"]) {
  const type = kind === "diode" ? "D" : kind.toUpperCase()
  const list = Object.entries(parameters).map(
    ([key, number]) => `${key}=${number}`
  )
  return `.model ${name} ${type}(${list.join(" ")})`
}
