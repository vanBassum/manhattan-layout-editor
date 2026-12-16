import { it } from 'vitest'
import { zcase, GROUPS } from './zo2'
it('zscan 3', async () => { for (const [n, e] of GROUPS[3]) await zcase(n, e) }, 3600000)
