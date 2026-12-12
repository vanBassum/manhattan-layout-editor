import type { IconName } from './icons'
import { SCHEMATIC_LAYERS, type SchematicLayers } from './layers'
import type { SchematicTool } from './schematic/SchematicView'
import { GridSettings, LayerToggles, RailMenu } from './panels'
import { ToolRail, type RailItem } from './ToolRail'

const SCHEMATIC_TOOLS: { id: SchematicTool; icon: IconName; label: string; title: string }[] = [
  {
    id: 'select',
    icon: 'select',
    label: 'Select',
    title:
      'Select (V): click parts, wires, labels and wire corners; Shift+click adds. Drag empty space to the right to ' +
      'select what lies inside, to the left for what it touches. Dragging the selection keeps its connections; ' +
      'Shift+drag moves it alone. Drag from a pin end to draw a wire (Shift: from a wire end). Del removes wires and labels',
  },
  {
    id: 'wire',
    icon: 'wire',
    label: 'Wire',
    title:
      'Wire (W): drag for one wire, or click corner by corner and double-click or Esc to stop. Space flips the bend. ' +
      'Ending on a pin, a wire end or the middle of a wire connects; crossing wires do not',
  },
  { id: 'label', icon: 'label', label: 'Label', title: 'Label (L): click a point to name its net; labels with the same name are connected. Double-click a label to rename it' },
  {
    id: 'noConnect',
    icon: 'noConnect',
    label: 'No connect',
    title: 'No connect: click a pin end to mark it as left unconnected on purpose, with a cross; the electrical check then accepts it. Click again to remove',
  },
  {
    id: 'probe',
    icon: 'probe',
    label: 'Probe',
    title: 'Probe: rest the pointer on a wire for its net\'s DC voltage or on a part for its readings, running the operating point when needed. Click to keep the readings open in a window you can drag and close',
  },
]

interface SchematicToolRailProps {
  tool: SchematicTool
  onToolChange: (tool: SchematicTool) => void
  onFit: () => void
  /** Something is selected that rotates and flips. */
  canTurn: boolean
  onRotate: () => void
  onFlip: (axis: 'horizontal' | 'vertical') => void
  gridLinesPerMajor: number
  onGridChange: (linesPerMajor: number) => void
  layers: SchematicLayers
  onLayersChange: (layers: SchematicLayers) => void
}

export function SchematicToolRail(props: SchematicToolRailProps) {
  const { tool, canTurn } = props
  const items: RailItem[] = [
    ...SCHEMATIC_TOOLS.map(({ id, icon, label, title }) => ({ id, group: 'Tools', icon, label, title, active: tool === id, onClick: () => props.onToolChange(id) })),
    { id: 'fit', group: 'Tools', icon: 'fit', label: 'Fit', title: 'Fit the schematic in view (F)', onClick: props.onFit },
    { id: 'rotate', group: 'Component', icon: 'rotate', label: 'Rotate', title: 'Rotate a quarter turn (Space)', disabled: !canTurn, onClick: props.onRotate },
    { id: 'flipH', group: 'Component', icon: 'flipHorizontal', label: 'Flip H', title: 'Mirror left to right (X)', disabled: !canTurn, onClick: () => props.onFlip('horizontal') },
    { id: 'flipV', group: 'Component', icon: 'flipVertical', label: 'Flip V', title: 'Mirror top to bottom (Y)', disabled: !canTurn, onClick: () => props.onFlip('vertical') },
  ]
  return (
    <ToolRail
      label="Schematic tools"
      items={items}
      end={
        <>
          <RailMenu icon="grid" label="Grid" title="Grid settings">
            <GridSettings linesPerMajor={props.gridLinesPerMajor} onChange={props.onGridChange} />
          </RailMenu>
          <RailMenu icon="eye" label="View" title="Choose what is drawn">
            <LayerToggles info={SCHEMATIC_LAYERS} layers={props.layers} onChange={props.onLayersChange} />
          </RailMenu>
        </>
      }
    />
  )
}
