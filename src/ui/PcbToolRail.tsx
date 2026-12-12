import type { MoveMode, Tool } from './pcb/Canvas'
import { PCB_LAYERS, type Layers } from './layers'
import { GridSettings, LayerToggles, RailMenu } from './panels'
import { ToolRail, type RailItem } from './ToolRail'

interface PcbToolRailProps {
  tool: Tool
  onToolChange: (tool: Tool) => void
  onFit: () => void
  moveMode: MoveMode
  onMoveModeChange: (mode: MoveMode) => void
  /** Parts are selected for the part buttons to act on. */
  partsSelected: boolean
  onRotate: () => void
  onResetLeads: () => void
  onChangeFootprint: () => void
  gridLinesPerMajor: number
  onGridChange: (linesPerMajor: number) => void
  layers: Layers
  onLayersChange: (layers: Layers) => void
}

export function PcbToolRail(props: PcbToolRailProps) {
  const { tool, moveMode, partsSelected } = props
  const items: RailItem[] = [
    {
      id: 'select',
      group: 'View',
      icon: 'select',
      label: 'Select',
      title: 'Select (V): drag empty space to select, Shift+drag adds',
      active: tool === 'select',
      onClick: () => props.onToolChange('select'),
    },
    {
      id: 'pan',
      group: 'View',
      icon: 'pan',
      label: 'Pan',
      title: 'Pan (H): drag empty space to move the view; middle mouse always pans',
      active: tool === 'pan',
      onClick: () => props.onToolChange('pan'),
    },
    { id: 'fit', group: 'View', icon: 'fit', label: 'Fit', title: 'Fit the board in view (F)', onClick: props.onFit },
    {
      id: 'anchor',
      group: 'Component',
      icon: 'moveBody',
      label: 'Anchor',
      title:
        'Anchor leads (M). On: dragging a part moves only its body, lead ends stay where they are soldered. ' +
        'Off: the leads move along. Shift+drag always takes the leads along.',
      active: moveMode === 'body',
      onClick: () => props.onMoveModeChange(moveMode === 'body' ? 'part' : 'body'),
    },
    { id: 'rotate', group: 'Component', icon: 'rotate', label: 'Rotate', title: 'Rotate: Space = 90°, Shift+Space = 15°', disabled: !partsSelected, onClick: props.onRotate },
    { id: 'leads', group: 'Component', icon: 'leads', label: 'Leads', title: "Straighten the selected parts' leads", disabled: !partsSelected, onClick: props.onResetLeads },
    {
      id: 'footprint',
      group: 'Component',
      icon: 'convert',
      label: 'Footprint',
      title: 'Choose another footprint for the selected parts',
      disabled: !partsSelected,
      onClick: props.onChangeFootprint,
    },
  ]
  return (
    <ToolRail
      label="Tools"
      items={items}
      end={
        <>
          <RailMenu icon="grid" label="Grid" title="Grid settings">
            <GridSettings linesPerMajor={props.gridLinesPerMajor} onChange={props.onGridChange} />
          </RailMenu>
          <RailMenu icon="eye" label="View" title="Choose what is drawn">
            <LayerToggles info={PCB_LAYERS} layers={props.layers} onChange={props.onLayersChange} opacityNote=" (below 50% the layer ignores clicks)" />
          </RailMenu>
        </>
      }
    />
  )
}
