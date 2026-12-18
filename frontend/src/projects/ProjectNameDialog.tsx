import { useState, type SubmitEvent } from "react"

import { DialogField } from "@/components/DialogField"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

interface Props {
  title: string
  initialName?: string
  action: string
  isPending: boolean
  /** Why the name was refused. */
  error: Error | null
  onSubmit: (name: string) => void
  onClose: () => void
}

/** Asks the name of a project that is about to be made. */
export function ProjectNameDialog({
  title,
  initialName = "",
  action,
  isPending,
  error,
  onSubmit,
  onClose,
}: Props) {
  const [name, setName] = useState(initialName)

  function submit(event: SubmitEvent) {
    event.preventDefault()
    onSubmit(name)
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <DialogField label="Name">
            <Input
              value={name}
              aria-invalid={error !== null}
              onChange={(event) => setName(event.target.value)}
            />
          </DialogField>
          {error && (
            <p role="alert" className="text-destructive">
              {error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {action}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
