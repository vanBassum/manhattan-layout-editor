import type { Meta, StoryObj } from "@storybook/react-vite"

import { SimulationStatus } from "@/viewer/simulation/SimulationStatus"
import { outdated, type Details, type Report } from "@/viewer/simulation/status"

/** What a transient of an amplifier says about itself. */
const details: Details = {
  title: "Transient",
  groups: [
    {
      name: "Simulation",
      facts: [
        ["Time", "0 – 30 ms"],
        ["Steps", "3,001"],
        ["Traces", "3, of R2"],
      ],
    },
    {
      name: "Last run",
      facts: [
        ["Simulator", "ngspice 45"],
        ["Took", "2.3 s"],
      ],
    },
    {
      name: "Accuracy",
      facts: [
        ["CH1 VIN", "< 0.01 %"],
        ["CH2 OUT", "0.2 %"],
      ],
      help: [
        "Everything is calculated once more with half the steps. The difference is how far the curves can be off.",
      ],
    },
  ],
}

const valid: Report = {
  status: { name: "Valid", look: "good" },
  notices: [],
  details,
}

/** Beside Run: whether the simulation can be trusted. Open it for the notices and the details. */
const meta: Meta<typeof SimulationStatus> = {
  title: "Simulation/Status and Simulation details",
  component: SimulationStatus,
  args: { report: valid, isBusy: false },
}
export default meta

type Story = StoryObj<typeof SimulationStatus>

export const Valid: Story = {}

export const NotMeasured: Story = {
  args: {
    report: {
      status: null,
      notices: [],
      details: { title: "Transient", groups: [] },
    },
  },
}

export const Measuring: Story = { args: { isBusy: true } }

export const Outdated: Story = {
  args: { report: { ...valid, notices: [outdated] } },
}

/** A part over its limits is no failed simulation: the status stays Valid, with a warning to look at. */
export const WithWarnings: Story = {
  args: {
    report: {
      ...valid,
      notices: [
        {
          kind: "limit",
          text: "Q1: 1.2 W of 0.625 W",
          actions: [{ label: "Show Q1", onClick: () => {} }],
        },
        {
          kind: "uncertain",
          text: "CH2 OUT can be 3 % off. A smaller Max step makes it more accurate.",
          actions: [{ label: "Set Max step to 1 µs", onClick: () => {} }],
        },
        { kind: "note", text: "R5: its limits are not known." },
      ],
    },
  },
}

export const Failed: Story = {
  args: {
    report: {
      status: null,
      notices: [
        {
          kind: "failed",
          text: "The simulator found no operating point.",
          traces: "R2 = 100 Ω",
        },
        { kind: "input", text: "The signal of V1 has no frequency." },
      ],
      details,
      retry: () => {},
    },
  },
}

/** An export that did not work comes here too. */
export const ExportFailed: Story = {
  args: {
    report: {
      ...valid,
      notices: [
        { kind: "action", text: "No file was made. The disk is full." },
      ],
    },
  },
}
