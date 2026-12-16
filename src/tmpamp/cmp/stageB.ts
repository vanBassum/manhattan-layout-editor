import { score, type Cfg } from './opt'
export const A: Cfg = { R9: '47', R16: '47', R8: '22', R17: '22' }
export async function stageB(part: number, of: number) {
  const cfgs: Cfg[] = []
  for (const c3 of ['33p', '47p', '68p', '82p']) for (const c8 of ['0', '1p', '2.2p', '4.7p']) for (const rd of ['33', '68', '100', '150']) for (const r3 of ['150', '270'])
    cfgs.push({ ...A, C3: c3, C8: c8, R18: rd, R19: rd, R3: r3 })
  for (const [i, c] of cfgs.entries()) if (i % of === part) await score(`B`, c)
}
