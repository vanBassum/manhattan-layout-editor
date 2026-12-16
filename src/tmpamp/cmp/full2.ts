import fs from 'node:fs'
import { design, dc, closedLoop, loopGain, noise, outputImpedance, harmonics, clip, maxAt1pct, square } from './bench'
export const S = './scratchpad'
const strip = (x: Awaited<ReturnType<typeof square>>) => ({ high: x.high, low: x.low, rise: x.rise, fall: x.fall })
export async function full2(name: string, part: number) {
  const d = design(`${S}/${name}.json`)
  const out: Record<string, unknown> = {}
  const save = () => fs.writeFileSync(`${S}/res_${name}_${part}.json`, JSON.stringify(out, null, 1))
  if (part === 0) {
    out.dc = await dc(d); out.cl = await closedLoop(d); out.zout = await outputImpedance(d); out.noise = await noise(d)
    out.loops = []
    for (const lv of [null, -8, -5, -2.5, 2.5, 5, 8]) (out.loops as unknown[]).push(await loopGain(d, lv))
  } else if (part === 1) {
    out.clip = await clip(d); out.p1pct = await maxAt1pct(d)
    out.small = strip(await square(d, 1, 20e-9, 20000, 2e-9))
    out.large = strip(await square(d, 5, 20e-9, 20000, 2e-9))
  } else {
    out.thd = {}
    for (const hz of [1000, 20000]) for (const a of [1, 5, 8]) (out.thd as Record<string, unknown>)[`${hz}_${a}`] = await harmonics(d, a, hz)
  }
  save()
}
