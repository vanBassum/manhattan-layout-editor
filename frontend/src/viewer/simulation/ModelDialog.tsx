import { useState, type SubmitEvent } from "react"

import type { Schemas } from "@/api/client"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { BenchProps } from "@/viewer/simulation/bench"

interface Props extends Pick<BenchProps, "onChange"> {
  /** Of the parts that the model is for. */
  value: string
  /** Undefined when there is none yet. */
  model: Schemas["BenchModel"] | undefined
  error: Error | null
  onClose: () => void
}

/** The SPICE model of a kind of transistor or diode, to see and to replace. */
export function ModelDialog({ value, model, error, onChange, onClose }: Props) {
  const [text, setText] = useState(model ? textOf(model) : "")
  const [origin, setOrigin] = useState(model?.origin ?? "")
  const [isRefused, setIsRefused] = useState(false)

  async function change(edit: { text: string | null; origin?: string }) {
    const isDone = await onChange?.({ type: "set_model", value, ...edit })
    setIsRefused(!isDone)
    if (isDone) {
      onClose()
    }
  }
  function submit(event: SubmitEvent) {
    event.preventDefault()
    void change({ text, origin })
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Model of {value}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <textarea
            aria-label="Model"
            placeholder={`.model ${value} NPN(IS=… BF=…)`}
            rows={9}
            spellCheck={false}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="w-full resize-y rounded-md border border-input bg-input/20 px-2 py-1 font-mono text-xs/relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 dark:bg-input/30"
          />
          <Input
            aria-label="Where it comes from"
            placeholder="Where it comes from"
            value={origin}
            onChange={(event) => setOrigin(event.target.value)}
          />
          {model && model.unused.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Not used by the simulator: {model.unused.join(", ")}
            </p>
          )}
          {isRefused && error && (
            <p role="alert" className="text-destructive">
              {error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            {model && (
              <Button
                variant="destructive"
                className="mr-auto"
                disabled={!onChange}
                onClick={() => void change({ text: null })}
              >
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!onChange}>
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
