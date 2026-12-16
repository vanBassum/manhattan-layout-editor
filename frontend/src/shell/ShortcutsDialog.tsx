import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const actions = [
  ["Select a part, pin or net", "Click"],
  ["Clear the selection", "Esc"],
  ["Move the drawing", "Drag"],
  ["Zoom", "Scroll or pinch"],
  ["Fit the drawing", "F"],
  ["Undo", "Ctrl Z"],
  ["Redo", "Ctrl Y"],
]

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard and mouse</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2">
          {actions.map(([action, how]) => (
            <div key={action} className="contents">
              <dt>{action}</dt>
              <dd className="text-right font-medium">{how}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
