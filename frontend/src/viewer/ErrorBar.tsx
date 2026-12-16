import { X } from "lucide-react"

import { IconButton } from "@/components/IconButton"

export function ErrorBar({
  message,
  onClose,
}: {
  message: string
  onClose?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 border-b bg-destructive/10 px-3 py-1.5 text-xs/relaxed text-destructive"
    >
      <p className="flex-1 py-0.5">{message}</p>
      {onClose && (
        <IconButton label="Close" size="icon-sm" onClick={onClose}>
          <X />
        </IconButton>
      )}
    </div>
  )
}
