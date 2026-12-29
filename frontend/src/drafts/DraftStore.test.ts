import { expect, test, vi } from "vitest"

import { afterSave, undone, withChange, type Change } from "@/drafts/draft"
import { DraftStore } from "@/drafts/DraftStore"

const value = (reference: string, value: string): Change => ({
  edit: { type: "set_value", reference, value },
  madeOn: 1,
})
const set = (tab: DraftStore, change: Change) =>
  tab.update("p1", (draft) => withChange(draft, change))
const changesIn = (tab: DraftStore) => tab.get("p1")?.changes
const loaded = async () => {
  const tab = new DraftStore()
  await tab.settled()
  return tab
}

test("two tabs that change something at the same moment both keep it", async () => {
  const [one, two] = [await loaded(), await loaded()]

  set(one, value("R1", "22k"))
  set(two, value("R2", "47k"))
  set(one, value("R3", "1k"))
  expect(changesIn(one)).toHaveLength(2)

  await vi.waitFor(() => {
    expect(changesIn(one)).toHaveLength(3)
    expect(changesIn(two)).toEqual(changesIn(one))
  })
  expect(changesIn(await loaded())).toEqual(changesIn(one))
})

test("a save in one tab leaves what another one did meanwhile", async () => {
  const [one, two] = [await loaded(), await loaded()]
  set(one, value("R1", "22k"))
  await vi.waitFor(() => expect(changesIn(two)).toHaveLength(1))
  const saved = changesIn(one)!

  set(two, value("R2", "47k"))
  one.update("p1", (draft) => afterSave(draft, saved))

  await vi.waitFor(() => {
    expect(changesIn(one)).toEqual([value("R2", "47k")])
    expect(changesIn(two)).toEqual([value("R2", "47k")])
  })
})

test("a sweeper that was kept with a target can still be saved, without it", async () => {
  const sweeper: Change = {
    edit: { type: "set_sweeper", name: "S1", start: 0, end: 5, points: 11 },
    madeOn: 1,
  }
  const old = { ...sweeper, edit: { ...sweeper.edit, target: "V1.Voltage" } }
  const first = await loaded()
  set(first, old)
  set(first, { ...old, madeOn: 2 })
  await first.settled()

  const tab = await loaded()
  expect(changesIn(tab)).toEqual([{ ...sweeper, madeOn: 2 }])
  tab.update("p1", undone)
  await tab.settled()
  expect(changesIn(tab)).toEqual([sweeper])
})

test("an edit that is called otherwise now is kept, and one that is gone does not stop the others", async () => {
  const old = (edit: object) => ({ edit, madeOn: 1 }) as unknown as Change
  const first = await loaded()
  set(first, old({ type: "set_temperature", celsius: 85, formula: "" }))
  set(first, old({ type: "set_sweep", sweep: null }))
  set(first, value("R1", "22k"))
  await first.settled()

  expect(changesIn(await loaded())).toEqual([
    {
      edit: { type: "set_environment", celsius: 85, formula: "" },
      madeOn: 1,
    },
    value("R1", "22k"),
  ])
})

test("undo takes back the last step, in whichever tab it was", async () => {
  const [one, two] = [await loaded(), await loaded()]
  set(one, value("R1", "22k"))
  set(one, value("R1", "33k"))
  await vi.waitFor(() => expect(changesIn(two)).toEqual([value("R1", "33k")]))

  two.update("p1", undone)

  await vi.waitFor(() => expect(changesIn(one)).toEqual([value("R1", "22k")]))
})

test("a browser that stores nothing still has it as long as the page is there", async () => {
  vi.stubGlobal("indexedDB", undefined)
  const tab = await loaded()

  set(tab, value("R1", "22k"))
  await tab.settled()

  expect(changesIn(tab)).toHaveLength(1)
})
