const actions = [
  ["Select a part, pin or net", "Click"],
  ["Clear the selection", "Esc"],
  ["Move the drawing", "Drag"],
  ["Zoom", "Scroll or pinch"],
  ["Fit the drawing", "F"],
  ["Save", "Ctrl S"],
  ["Undo", "Ctrl Z"],
  ["Redo", "Ctrl Y"],
]

/** What can be done with the keyboard and the mouse. */
export function ShortcutsSettings() {
  return (
    <dl className="grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-2">
      {actions.map(([action, how]) => (
        <div key={action} className="contents">
          <dt>{action}</dt>
          <dd className="text-right text-muted-foreground">{how}</dd>
        </div>
      ))}
    </dl>
  )
}
