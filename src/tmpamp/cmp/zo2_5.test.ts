import { it } from 'vitest'
import { zcase } from './zo2'
it('zscan iq', async () => { for (const q of [40, 60, 100]) await zcase('Iq ' + q, {}, q) }, 3600000)
