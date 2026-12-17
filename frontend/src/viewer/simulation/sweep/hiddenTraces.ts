/** The values of the second parameter of which the curves are hidden. Of another parameter they would mean something else. */
export interface HiddenTraces {
  of: string
  values: number[]
}

export const noHidden: HiddenTraces = { of: "", values: [] }
