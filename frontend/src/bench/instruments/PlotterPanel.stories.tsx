import type { Meta, StoryObj } from "@storybook/react-vite"
import { ChartScatter } from "lucide-react"
import { fn } from "storybook/test"

import { PlotterPanel } from "@/bench/instruments/PlotterPanel"
import { Panel } from "@/bench/Panel"

/** The current gain of a transistor, as somebody measures it by hand: collector and base current in A. */
const samples = [
  [0.0001, 1.67e-6],
  [0.0002, 2.63e-6],
  [0.0005, 5.1e-6],
  [0.001, 8.8e-6],
  [0.002, 1.6e-5],
  [0.005, 3.88e-5],
  [0.01, 8.47e-5],
  [0.02, 2.06e-4],
  [0.05, 8.33e-4],
  [0.1, 2.78e-3],
  [0.2, 1e-2],
].map(([collector, base]) => ({
  "VCE.Current": collector,
  "IB.Current": base,
}))

/** A plotter on the bench, at the size it comes there: 8 by 7 cells. */
const meta: Meta<typeof PlotterPanel> = {
  title: "Bench/PlotterPanel",
  component: PlotterPanel,
  decorators: [
    (Story, { args }) => (
      <div className="h-[448px] w-[512px] p-1.5">
        <Panel
          title={`${args.plotter.name} · Plotter`}
          icon={<ChartScatter />}
          isMaximized={false}
          isActive={false}
          onToggleMaximized={fn()}
          onRemove={fn()}
          moveHandle={{}}
        >
          <Story />
        </Panel>
      </div>
    ),
  ],
  args: {
    plotter: {
      name: "P1",
      x: "VCE.Current",
      y: "VCE.Current / IB.Current",
      isLogX: true,
      isLogY: false,
      series: "",
    },
    readings: [
      { name: "VCE.Voltage", unit: "V" },
      { name: "VCE.Current", unit: "A" },
      { name: "IB.Current", unit: "A" },
    ],
    samples,
    onClear: fn(),
    onChange: fn(),
  },
}
export default meta
type Story = StoryObj<typeof PlotterPanel>

export const Measured: Story = {}
/** At three collector voltages, each with its own colour. */
export const Series: Story = {
  args: {
    plotter: { ...meta.args!.plotter!, series: "VCE.Voltage" },
    samples: [1, 5, 10].flatMap((volts) =>
      samples.map((sample) => ({
        ...sample,
        "VCE.Voltage": volts,
        "VCE.Current": sample["VCE.Current"] * (1 + volts / 40),
      }))
    ),
  },
}
/** Cleared: the next run or change gives the first point. */
export const Cleared: Story = { args: { samples: [] } }
export const BothLogarithmic: Story = {
  args: { plotter: { ...meta.args!.plotter!, isLogY: true } },
}
/** Just put on the bench: nothing is along the axes yet. */
export const New: Story = {
  args: {
    plotter: {
      name: "P1",
      x: "",
      y: "",
      isLogX: false,
      isLogY: false,
      series: "",
    },
    samples: [],
  },
}
/** The source it read is no longer on the bench. */
export const UnknownReading: Story = {
  args: { plotter: { ...meta.args!.plotter!, x: "VCC.Current" } },
}
/** Measured with other axes: without a base current there is no gain. */
export const NotAllShown: Story = {
  args: {
    samples: [...samples, { "VCE.Current": 0.001, "IB.Current": 0 }],
  },
}
/** On an older version: it cannot be changed. */
export const ReadOnly: Story = { args: { onChange: null } }
