import { Button } from "@/components/ui/button"

interface Props {
  version: number
  isPending: boolean
  onRestore: () => void
  onLeave: () => void
}

export function OldVersionBar({
  version,
  isPending,
  onRestore,
  onLeave,
}: Props) {
  return (
    <div className="flex items-center gap-2 border-b bg-muted px-3 py-1 text-xs">
      <span className="flex-1 font-medium">Version {version}</span>
      <Button size="sm" onClick={onRestore} disabled={isPending}>
        Restore
      </Button>
      <Button size="sm" variant="outline" onClick={onLeave}>
        Back to current
      </Button>
    </div>
  )
}
