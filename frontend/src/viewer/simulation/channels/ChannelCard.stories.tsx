import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { SelectMenu } from "@/components/SelectMenu"
import { onCard } from "@/stories/frames"
import { useIsDark } from "@/settings/useIsDark"
import { ChannelCard } from "@/viewer/simulation/channels/ChannelCard"
import type { Look } from "@/viewer/simulation/channels/looks"

interface Args {
  reading: string
  unit: string | undefined
  hue: number
  isHidden: boolean
  isOpen: boolean
  isWide: boolean
  problem: string
  waiting: string
  canRemove: boolean
}

/** The card with what the app gives it: a menu of readings, and a look that changes. */
function Channel({
  reading,
  unit,
  hue,
  isHidden,
  isOpen,
  isWide,
  problem,
  waiting,
  canRemove,
}: Args) {
  const isDark = useIsDark()
  const [look, setLook] = useState<Look>({
    hue,
    isHidden,
    perDivision: null,
    offset: 0,
  })
  const [shown, setShown] = useState(reading)
  const [open, setOpen] = useState(isOpen)
  return (
    <ChannelCard
      name="CH1"
      label={shown}
      unit={unit}
      look={look}
      subject={
        <div className="min-w-0 flex-1">
          <SelectMenu
            label="Reading of CH1"
            value={shown}
            options={["VIN", "OUT", "VCC", "Q1"].map((name) => ({
              value: name,
              name,
            }))}
            onChange={setShown}
          />
        </div>
      }
      isWide={isWide}
      problem={problem || undefined}
      waiting={waiting || null}
      size={12}
      auto={{ perDivision: 2, offset: 0 }}
      isOpen={open}
      isDark={isDark}
      onRemove={canRemove ? () => {} : null}
      onLook={(update) => setLook((current) => ({ ...current, ...update }))}
      onOpen={() => setOpen(true)}
    />
  )
}

/** One channel: open in four lines, folded only a label. Click the label to open it. */
const meta: Meta<Args> = {
  title: "Simulation/ChannelCard",
  decorators: [onCard],
  render: (args) => <Channel key={JSON.stringify(args)} {...args} />,
  args: {
    reading: "OUT",
    unit: "V",
    hue: 1,
    isHidden: false,
    isOpen: true,
    isWide: false,
    problem: "",
    waiting: "",
    canRemove: true,
  },
  argTypes: { hue: { control: { type: "range", min: 0, max: 9 } } },
}
export default meta

type Story = StoryObj<Args>

export const Open: Story = {}

export const Collapsed: Story = { args: { isOpen: false } }

export const Hidden: Story = { args: { isHidden: true } }

/** What it looks at is not in the circuit. */
export const WithAProblem: Story = {
  args: {
    reading: "Q3",
    unit: undefined,
    problem: "Q3 is not in the circuit.",
  },
}

export const CollapsedWithAProblem: Story = {
  args: {
    reading: "Q3",
    unit: undefined,
    problem: "Q3 is not in the circuit.",
    isOpen: false,
  },
}

/** Not in the chart now, though nobody hid it. */
export const Waiting: Story = {
  args: { waiting: "Only two units fit in one chart: V and A are in it now." },
}

/** Nothing can be changed, as with an older version. */
export const ReadOnly: Story = { args: { canRemove: false } }

/** AC has more menus beside each other, so it is wider. */
export const Wide: Story = { args: { isWide: true } }
