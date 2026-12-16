import { score, type Cfg } from './opt'
export async function stageA(part: number, of: number) {
  const cfgs: Cfg[] = []
  for (const r9 of ['47', '68', '100', '150']) for (const r8 of ['22', '47', '82']) for (const r11 of ['10', '27', '47'])
    cfgs.push({ R9: r9, R16: r9, R8: r8, R17: r8, R11: r11, R14: r11 })
  for (const [i, c] of cfgs.entries()) if (i % of === part) await score(`A ${JSON.stringify(c)}`, c)
}
