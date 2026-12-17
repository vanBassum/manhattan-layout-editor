import { ChevronDown } from "lucide-react"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Choice } from "@/drafts/Choice"
import { isSame } from "@/drafts/draft"
import { isBlocked, useDraft } from "@/drafts/useDraft"
import { useSave } from "@/drafts/useSave"
import { partsOf, targetOf } from "@/viewer/edits"
import { useHistory } from "@/viewer/useDesign"

/** Saves what is not saved of a project, also with Ctrl+S. What has to be chosen first shows under it. */
export function SaveButton({ projectId }: { projectId: string }) {
  const { data: history } = useHistory(projectId)
  const draft = useDraft(projectId, history?.version)
  const { mutate: save, isPending, data, error, reset } = useSave(projectId)
  const canSave = draft.changes.length > 0 && !isPending
  // Until somebody chose: then it is another change, or none.
  const blocked = draft.pending.filter(
    (pending) =>
      isBlocked(pending) &&
      data?.some(({ change }) => isSame(change, pending.change))
  )

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        if (
          !event.repeat &&
          !document.querySelector("[data-slot=dialog-content]")
        ) {
          // What is being typed counts as well.
          ;(document.activeElement as HTMLElement | null)?.blur()
          save()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [save])

  return (
    <div className="flex shrink-0">
      <Popover
        open={blocked.length > 0 || error !== null}
        onOpenChange={(open, { reason }) => {
          if (!open && reason !== "trigger-press") {
            reset()
          }
        }}
      >
        <PopoverTrigger
          render={
            <Button
              title="Save (Ctrl+S)"
              disabled={!canSave}
              onClick={() => save()}
              className="rounded-r-none"
            >
              Save
            </Button>
          }
        />
        <PopoverContent align="end" className="gap-2">
          {error ? (
            <p role="alert" className="text-destructive">
              {error.message}
            </p>
          ) : (
            blocked.map((pending) => {
              const { edit } = pending.change
              return (
                <div key={targetOf(edit)}>
                  <PopoverTitle>{partsOf(edit)[0]}</PopoverTitle>
                  <Choice pending={pending} draft={draft} />
                </div>
              )
            })
          )}
        </PopoverContent>
      </Popover>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon"
              aria-label="More about saving"
              disabled={!canSave}
              className="w-6 rounded-l-none border-l-primary-foreground/30"
            />
          }
        >
          <ChevronDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={draft.discard}>
            Discard changes
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
