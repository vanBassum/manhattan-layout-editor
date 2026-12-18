import type { HelpPart, SectionHelp } from "@/components/ContextHelp"
import type { Help } from "@/components/HelpHint"
import {
  SignalFigure,
  StepFigure,
  TimeFigure,
  TrimmerFigure,
} from "@/viewer/simulation/figures"

/**
 * What there is to know about the settings beside the drawing: one help for each section, with a part for every field
 * that needs one, under the name of that field.
 */

export const sourcesHelp: SectionHelp = {
  title: "DC sources",
  text: "A direct voltage between a net and ground, in place of your power supply. An input that only has a capacitor on it needs one too, of 0 V. The signal of a frequency response or of a measurement over the time is not set here, but under AC signal or Signals.",
}

export const trimmersHelp = (percent: number | null): SectionHelp => ({
  title: "Trimmers",
  text: "How far the wiper is from pin 1. With a multimeter: the resistance from pin 1 to the wiper, as a part of the whole.",
  figure: <TrimmerFigure percent={percent ?? 50} />,
})

export const temperatureHelp: SectionHelp = {
  title: "Temperature",
  text: "All parts have this temperature. Nothing warms itself up, so a circuit that runs away does not show here.",
  facts: [
    ["Lowest", "-55 °C"],
    ["Highest", "175 °C"],
  ],
}

export const modelsHelp: SectionHelp = {
  title: "Models",
  text: "How a transistor or diode behaves, as its maker describes it. One model counts for all parts with that value. Paste a .model from a SPICE library.",
}

export const limitsHelp: SectionHelp = {
  title: "Limits",
  text: "The most that a part can take, from its datasheet. They only warn: a measurement is as valid with something exceeded, and the simulator goes on as if the part can take it. Over the time a voltage is too much at any moment, and a power or a continuous current when its average over a period is. A peak current only counts for the pulses that its datasheet gives it for. The temperature below counts as that of the air. A safe operating area and parts that warm up are not checked, so within its limits is not the same as safe.",
}

/** The fields of every range of values that is swept. */
const rangeParts: HelpPart[] = [
  {
    name: "Parameter",
    text: "What changes. Your design keeps the value it has: only the measurement uses these.",
  },
  { name: "From", text: "The first value that is measured." },
  {
    name: "To",
    text: "The last value. When the steps do not end there, the sweep stops at the last one before it.",
  },
  {
    name: "Spacing",
    text: "Step: how far two values are apart. Points: how many values there are, From and To included, so 0 to 100 in 3 points is 0, 50 and 100.",
  },
  {
    name: "Points",
    text: "How many values there are, From and To included. They are as far apart.",
    facts: [["At most", "5000 points in all"]],
  },
  {
    name: "Step",
    text: "How far two points are apart. Between them the graph has a straight line, so a step that is too large misses a peak.",
    figure: <StepFigure />,
    facts: [["At most", "5000 points in all"]],
  },
  {
    name: "Log",
    text: "Points that are each the same factor apart, such as 1, 10 and 100 µA: as many in every decade. From has to be above 0. How the graph is drawn is set apart from this.",
    facts: [["At most", "5000 points in all"]],
  },
  {
    name: "List",
    text: "The values themselves, apart by commas, such as -40, 25, 125. Each counts once, from low to high.",
  },
]

export const sweepHelp: SectionHelp = {
  title: "Sweep",
  text: "Does the analysis again and again while one or two values change. Without it there is one measurement, of what is set below. Switching it off keeps these settings.",
  parts: [
    {
      name: "Parameter",
      text: "What changes from point to point. The circuit is measured again for every value. Your design keeps the value it has. The graph has it along x, unless you choose another reading for its x-axis with the channels.",
    },
    {
      name: "Traces",
      text: "A second parameter. The whole curve is measured again for each of its values, such as for every temperature. A few values read best.",
      facts: [["At most", "50 traces"]],
    },
    ...rangeParts,
  ],
}

export const parameterSweepHelp: SectionHelp = {
  title: "Sweep",
  text: "A parameter that changes between the curves, such as a capacitor. Everything is measured again for each of its values, and each gives a trace. Your design keeps the value it has. Switching it off keeps these settings.",
  facts: [["At most", "50 traces"]],
  parts: rangeParts,
}

export const frequenciesHelp: SectionHelp = {
  title: "Frequencies",
  text: "From the lowest to the highest frequency that is measured. At 0 Hz there is only the operating point.",
  facts: [
    ["Lowest", "0.001 Hz"],
    ["Highest", "1 THz"],
  ],
  parts: [
    {
      name: "Spacing",
      text: "Logarithmic has as many points in every decade, as a Bode plot does. Linear has them at the same distance.",
    },
    {
      name: "Points",
      text: "How close the frequencies are. A sharp resonance between two of them does not show; where the phase turns fast, the measurement warns.",
      facts: [["At most", "2000 frequencies"]],
    },
  ],
}

export const excitationHelp: SectionHelp = {
  title: "AC signal",
  text: "The source that gets a small signal on top of its direct voltage, which is set under DC sources. All others have none. A ratio such as the gain does not depend on the amplitude, and nothing clips: the measurement is linear.",
  parts: [
    {
      name: "Amplitude",
      text: "The size of the small signal, as the simulator takes it: not a peak and not an RMS value, but the length of a phasor. The other values are in the same measure.",
    },
    {
      name: "Phase",
      text: "Where the signal starts. Every other phase is counted from it.",
    },
  ],
}

export const signalsHelp: SectionHelp = {
  title: "Signals",
  text: "What the sources do from t = 0. Several can have one at the same time. A source without one keeps its direct value, and so does the design: nothing here changes it.",
  figure: (lit) => <SignalFigure lit={lit} />,
  parts: [
    {
      name: "Amplitude",
      text: "From the middle to the top: the peak. From the bottom to the top is twice as much.",
    },
    { name: "Offset", text: "The middle, that the sine goes around." },
    {
      name: "Frequency",
      text: "How many periods there are in a second.",
    },
    {
      name: "Phase",
      text: "Where in its period the sine begins, once the delay is over. At 90° it begins at the top.",
    },
    {
      name: "Delay",
      text: "How long the signal stays at its first level before it begins.",
    },
    { name: "Low", text: "The lowest level." },
    { name: "High", text: "The highest level." },
    {
      name: "Rise",
      text: "How long it takes to go from the low to the high level, all the way.",
    },
    { name: "Fall", text: "How long it takes to go back." },
    { name: "Width", text: "How long a pulse stays high, between its edges." },
    {
      name: "Period",
      text: "From the beginning of one pulse to that of the next.",
    },
    { name: "Duty cycle", text: "The part of a period that it is high." },
    {
      name: "Rising",
      text: "The part of a period that it goes up. At 50 % it goes up as fast as it goes down.",
    },
    { name: "From", text: "The level before the step." },
    { name: "To", text: "The level after the step." },
    {
      name: "Before",
      text: "Rest: every source is at its direct value, and goes to the first level of its signal in the time of an edge. First level: as if it was there forever, so that a coupling capacitor is already charged.",
    },
  ],
}

export const timeHelp: SectionHelp = {
  title: "Simulation time",
  text: "How long the circuit is followed.",
  figure: (lit) => <TimeFigure lit={lit} />,
  facts: [["At most", "200,000 steps for a trace"]],
  parts: [
    {
      name: "Start",
      text: "It is always calculated from 0, so a later start only leaves out how the circuit settles.",
    },
    {
      name: "Stop",
      text: "The end of the measurement.",
      facts: [["By itself", "3 periods of every signal"]],
    },
    {
      name: "Max step",
      text: "The longest time between two points: the simulator takes smaller ones where something changes fast. A smaller one is more accurate and takes longer.",
    },
  ],
}

export const advancedHelp: SectionHelp = {
  title: "Advanced",
  text: "How the simulator calculates. As it is, it fits nearly every circuit.",
  parts: [
    {
      name: "Method",
      text: "Trapezoidal is the most accurate. It can give an oscillation at every step that the circuit does not have: then the measurement warns, and Gear does not have it.",
    },
    {
      name: "Check",
      text: "Calculates everything once more with half the steps. The largest difference anywhere says about how large the error is. It is an indication and no guarantee: an error that both have does not show. The measurement takes about three times as long.",
    },
  ],
}

export const spectrumHelp: SectionHelp = {
  title: "Spectrum",
  text: "Which part of the measurement the spectrum is of. By itself that is nearly always right. Nothing here changes the circuit or the curves over the time: after a change the spectrum is made again by itself.",
  parts: [
    {
      name: "Periods",
      text: "How many periods of the signal it is of, always whole ones: then nothing leaks from one frequency into another. With more of them two frequencies close to each other come apart. With several signals it is the period in which all of them repeat.",
      facts: [
        ["At least", "4"],
        ["By itself", "at most 20, after the first third"],
      ],
    },
    {
      name: "Ends at",
      text: "The end of that part. Leave it at the end of the measurement: there the circuit has settled the most.",
    },
    {
      name: "Up to",
      text: "The highest frequency. The distortion needs every harmonic up to the tenth. A higher frequency needs a smaller Max step, with at least 20 steps in a period of it. To look at a part of it, zoom in the graph.",
    },
    {
      name: "Window",
      text: "How the ends of that part are faded, so that slow drift does not look like a harmonic. Blackman-Harris does that the best. Hann tells frequencies apart a little better. Rectangular takes it as it is, for when nothing drifts.",
    },
  ],
}

export const cutoffHelp: Help = {
  title: "−3 dB points",
  text: "Where the gain is 1/√2 of what it is at the reference: half of the power. The line in the graph is that reference. Another one gives other points, so choose a frequency where the circuit does its work, or the highest gain.",
}

export const smallSignalsHelp: Help = {
  title: "Small signals",
  text: "The amplitude of every voltage and current at this frequency. Point at a part or a wire for its phase: below 0 it lags behind a signal of 0°. The other way around, a current differs 180°, so it matters how it is counted.",
  facts: [
    ["Part", "from pin 1 to pin 2"],
    ["Diode", "from anode to cathode"],
    ["Transistor", "into collector and base"],
    ["Wire", "into the part that is named"],
  ],
}

export const momentHelp: Help = {
  title: "A moment",
  text: "Everything in the circuit at one step of the simulator. The arrows point the way the current goes at that moment. A capacitor or an inductor with a power below 0 gives back what it took. The mean is over the part that the strip shows, and only says something when that is a whole number of periods.",
  facts: [
    ["Drag", "to another moment"],
    ["← →", "one step"],
    ["Page Up, Down", "10 steps"],
  ],
}

export const scopeHelp: SectionHelp = {
  title: "Oscilloscope",
  text: "How the measurement is shown. Nothing here changes the simulation. Scroll for more or less time, and drag the curves to move. A marker at the side is the 0 of its channel: drag it to move that curve. The offset of a channel is the value in the middle of the screen.",
  parts: [
    {
      name: "Time/div",
      text: "How much time one of the 10 divisions across the screen is. − and + go a step down and up.",
    },
    {
      name: "Position",
      text: "Which time is in the middle of the screen, counted from the trigger, or from the start without one.",
    },
    {
      name: "Trigger",
      text: "The channel whose crossing of the level is the 0 of the time, on the rising or the falling edge: the moment in the middle of the measurement. Off counts the time from the start.",
    },
    {
      name: "Level",
      text: "Where the channel has to cross. Auto is halfway between its lowest and its highest value.",
    },
  ],
  facts: [
    ["Screen", "10 × 8 divisions"],
    ["Fit", "all of the simulation"],
    ["In brackets", "the time from its start"],
  ],
}

export const measurementsHelp: Help = {
  title: "Measurements",
  text: "Of every step of the simulation, whatever is on the screen and whatever the coupling. The highest, the lowest and peak to peak are of everything. The mean, RMS and the levels are of the last period in which all signals repeat, or of everything when there is none. An edge is from 10 to 90 % between the levels, and the last one counts. A dash is for what has no meaning, such as the overshoot of a sine.",
}

export const analysisWindowHelp: Help = {
  title: "Analysis window",
  text: "The part of the measurement that the spectrum is of. Drag it or one of its ends: it jumps by whole periods. In the first periods the circuit still settles, so leave those out.",
}

export const spectrumMeasurementsHelp: Help = {
  title: "Measurements",
  text: "Of the part in the analysis window. dBc is the level to the fundamental of the same curve. THD is H2 to H10 together, as a part of the fundamental. With < in front it is less than the calculation can tell. How far that is, is known from calculating everything once more with half the steps. There is no noise of parts in it, and parts do not warm up, so a real circuit can be worse. A clean spectrum does not prove that a circuit is stable.",
}
