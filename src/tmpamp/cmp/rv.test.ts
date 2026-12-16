import { it } from 'vitest'
import { trimmed } from './opt'
import { pick } from './stageD'
it('rv', async () => { const t = await trimmed(pick, 0.027); console.log('RV', (t.rv / 10000).toFixed(4), t.iq) }, 600000)
