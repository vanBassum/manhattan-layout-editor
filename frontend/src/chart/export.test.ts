import { expect, test } from "vitest"

import { csvOf, svgOf } from "@/chart/export"
import { sightOf } from "@/chart/sight"
import type { ChartData, ChartStyle } from "@/chart/types"

const style: ChartStyle = {
  isLogX: false,
  logScales: [],
  hasGrid: true,
  hasPoints: false,
}

const data: ChartData = {
  x: { label: "RV1", unit: "%", values: [0, 50, 100] },
  scales: [{ id: "a", label: "Current", unit: "A" }],
  curves: [
    {
      id: "1",
      scale: "a",
      color: "#112233",
      unit: "A",
      values: [0.001, null, 0.003],
      column: "|Ic(Q2)|",
      columnColor: "#112233",
      row: "25 °C",
    },
  ],
  marks: [],
}

test("the values go out as they are, and what was not measured stays empty", () => {
  expect(csvOf(data, ".")).toBe(
    '\ufeff"RV1 (%)","|Ic(Q2)| 25 °C (A)"\r\n0,0.001\r\n50,\r\n100,0.003\r\n'
  )
  expect(csvOf(data, ",")).toContain("0;0,001\r\n50;\r\n100;0,003")
})

test("curves with their own values of x get their own rows", () => {
  const curve = data.curves[0]
  const own: ChartData = {
    ...data,
    curves: [
      { ...curve, x: [0, 100], values: [1, 2] },
      { ...curve, id: "2", x: [0, 100], values: [3, 4], column: "VOUT" },
      { ...curve, id: "3", x: [50], values: [5], row: "50 °C" },
    ],
  }
  expect(csvOf(own, ".").split("\r\n")).toEqual([
    '\ufeff"RV1 (%)","Trace","|Ic(Q2)| (A)","VOUT (A)"',
    '0,"25 °C",1,3',
    '100,"25 °C",2,4',
    '50,"50 °C",5,',
    "",
  ])
})

test("a picture is one that any program can read, with what is in sight", () => {
  const title = "Amp <1> & 2"
  const svg = svgOf(data, sightOf(data, {}, style), { title, hasGrid: true })

  const picture = new DOMParser().parseFromString(svg, "image/svg+xml")
  expect(picture.querySelector("parsererror")).toBeNull()
  const texts = [...picture.querySelectorAll("text")].map((t) => t.textContent)
  expect(texts).toEqual(
    expect.arrayContaining([
      title,
      "|Ic(Q2)| 25 °C",
      "RV1 (%)",
      "Current",
      "3 mA",
      "100",
    ])
  )
  // Two points apart from each other: no line between them.
  expect(svg).not.toMatch(/stroke="#112233"[^>]*d="[^"]*L/)
  expect(svg).not.toContain("NaN")
})

test("a picture shows where something gets too much", () => {
  const limited: ChartData = {
    ...data,
    limits: [
      {
        name: "Q5",
        unit: "W",
        row: "25 °C",
        from: 1,
        to: 2,
        uses: [
          { actual: 0.8, allowed: 0.75 },
          { actual: 0.9, allowed: 0.75 },
        ],
        about: "",
      },
    ],
  }
  const svg = svgOf(limited, sightOf(limited, {}, style), {
    title: "",
    hasGrid: false,
  })

  expect(svg).toContain(">Q5 · 750 mW<")
  expect(svg).not.toContain("NaN")
})

test("what has a name on the screen has it in the picture too", () => {
  const named: ChartData = {
    ...data,
    callouts: [
      { curve: "1", y: 0.002, text: "0 dB" },
      { curve: "1", x: 30, y: 0.001, text: "−3 dB" },
      { curve: "1", x: 400, y: 0.001, text: "Out of sight" },
      { curve: "2", y: 0.001, text: "Of a curve that is hidden" },
    ],
  }
  const svg = svgOf(named, sightOf(named, {}, style), {
    title: "",
    hasGrid: false,
  })

  expect(svg).toContain(">0 dB<")
  expect(svg).toContain(">−3 dB<")
  expect(svg).not.toContain("Out of sight")
  expect(svg).not.toContain("hidden")
})
