import { build, trim, type Vals } from './tr'
import { vals, margins } from './bb'
import { AU } from './au.test'
import { zscan, logz } from './zo'
export async function zcase(name: string, edits: Vals, iq = AU.iq, withMargins = false) {
  const v = { ...vals(AU), ...edits }
  const { rv, iq: got } = await trim({}, iq / 1000, v)
  const d = build({}, rv, 1, v)
  const z = await zscan(d)
  const r: Record<string, unknown> = { name, edits, iq, got: got * 1e3, rv, ...z }
  if (withMargins) { const m = await margins(d); r.pm = m.pm; r.gm = m.gm; r.pmAt = m.pmAt; r.gmAt = m.gmAt }
  logz('zo_scan.jsonl', r)
  return r
}
export const GROUPS: [string, Vals][][] = [
  [['nu', {}], ['R10/R15 0', { R10: '0.01', R15: '0.01' }], ['R10/R15 4.7', { R10: '4.7', R15: '4.7' }], ['R10/R15 22', { R10: '22', R15: '22' }], ['R10/R15 47', { R10: '47', R15: '47' }]],
  [['R11/R14 10', { R11: '10', R14: '10' }], ['R11/R14 47', { R11: '47', R14: '47' }], ['R11/R14 100', { R11: '100', R14: '100' }], ['R11/R14 220', { R11: '220', R14: '220' }]],
  [['R8/R17 0', { R8: '0.01', R17: '0.01' }], ['R8/R17 100', { R8: '100', R17: '100' }], ['R8/R17 330', { R8: '330', R17: '330' }], ['R8/R17 1k', { R8: '1k', R17: '1k' }]],
  [['R9/R16 22', { R9: '22', R16: '22' }], ['R9/R16 100', { R9: '100', R16: '100' }], ['R9/R16 220', { R9: '220', R16: '220' }], ['R12/R13 0.22', { R12: '0.22', R13: '0.22' }], ['R12/R13 1', { R12: '1', R13: '1' }]],
  [['C3 47p', { C3: '47p' }], ['C3 150p', { C3: '150p' }], ['C3 270p', { C3: '270p' }], ['C8 0', { C8: '0' }], ['C8 10p', { C8: '10p' }]],
]
