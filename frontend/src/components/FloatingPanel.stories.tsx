import type { Meta, StoryObj } from "@storybook/react-vite"
import { Plus } from "lucide-react"
import { useState, type ReactNode } from "react"

import {
  FloatingLayer,
  FloatingPanel,
  type Corner,
} from "@/components/FloatingPanel"
import { IconButton } from "@/components/IconButton"
import { inGraph } from "@/stories/frames"

interface Args {
  corner: Corner
  isResizable: boolean
}

function Floating({
  corner,
  isResizable,
  children,
}: Args & { children: ReactNode }) {
  const [isShown, setIsShown] = useState(true)
  return (
    <FloatingLayer storageKey={`story.${corner}.${isResizable}`}>
      {isShown ? (
        <FloatingPanel
          title="Measurements"
          corner={corner}
          isResizable={isResizable}
          actions={
            <IconButton label="Add a measurement" size="icon-xs">
              <Plus />
            </IconButton>
          }
          onClose={() => setIsShown(false)}
        >
          {children}
        </FloatingPanel>
      ) : (
        <button
          className="pointer-events-auto m-3 text-primary underline"
          onClick={() => setIsShown(true)}
        >
          Show it again
        </button>
      )}
    </FloatingLayer>
  )
}

/** A window over a graph: drag it by its bar, close it with the cross, make it larger by its corner. */
const meta: Meta<Args> = {
  title: "Layout/FloatingPanel",
  decorators: [inGraph],
  args: { corner: "top-right", isResizable: false },
  argTypes: {
    corner: {
      control: "inline-radio",
      options: ["top-left", "top-right", "bottom-left", "bottom-right"],
    },
  },
  render: (args) => (
    <Floating key={`${args.corner}${args.isResizable}`} {...args}>
      <dl className="grid grid-cols-[auto_auto] gap-x-4 tabular-nums">
        <dt className="text-muted-foreground">Vpp</dt>
        <dd className="text-right">2.83 V</dd>
        <dt className="text-muted-foreground">RMS</dt>
        <dd className="text-right">1.00 V</dd>
        <dt className="text-muted-foreground">Freq</dt>
        <dd className="text-right">1.00 kHz</dd>
      </dl>
    </Floating>
  ),
}
export default meta

type Story = StoryObj<Args>

export const InACorner: Story = {}

export const Resizable: Story = {
  args: { corner: "bottom-left", isResizable: true },
}
