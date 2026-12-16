import fs from 'node:fs'
import { design, harmonics, maxAt1pct, square } from './bench'
export const S = './scratchpad'
const strip = (x: Awaited<ReturnType<typeof square>>) => ({ high: x.high, low: x.low, rise: x.rise, fall: x.fall })
export async function full(name: string) {
  const d = design(`${S}/${name}.json`)
  const file = `${S}/res_${name}.json`
  const out = JSON.parse(fs.readFileSync(file, 'utf8'))
  const save = () => fs.writeFileSync(file, JSON.stringify(out, null, 1))
  out.small = strip(await square(d, 1, 20e-9, 20000, 2e-9))
  out.large = strip(await square(d, 8, 20e-9, 20000, 2e-9))
  out.reproA = strip(await square(d, 0, 100e-9, 2000, 20e-9, 0.7, true))
  out.reproB = strip(await square(d, 0, 50e-9, 20000, 2e-9, 1.0, true))
  save()
  out.thd = {}
  for (const hz of [1000, 20000]) for (const a of [1, 5, 8]) out.thd[`${hz}_${a}`] = await harmonics(d, a, hz)
  save()
  out.p1pct = await maxAt1pct(d); save()
  console.log('DONE', name)
}
