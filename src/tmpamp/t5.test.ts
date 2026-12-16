import { it } from 'vitest'
import { evaluate } from './amp'
import { variants, opts } from './vars'
it('batch 5', async () => {
  for (const [name, mod, iq] of variants.filter((_, i) => i % 6 === 5)) await evaluate(name, mod, { ...opts, iq: iq ?? 18 })
}, 3600000)
