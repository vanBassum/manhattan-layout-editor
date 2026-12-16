import { it } from 'vitest'
import { evaluate } from './tr'
it('ks', async () => {
  await evaluate('k_q9_3503', { Q9: 'KSC3503' })
  await evaluate('k_q11_1381', { Q11: 'KSA1381' })
  await evaluate('k_q11_1381v', { Q11: 'KSA1381v' })
  await evaluate('k_3503_1381v', { Q9: 'KSC3503', Q11: 'KSA1381v' })
}, 3600000)
