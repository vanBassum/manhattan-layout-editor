import { it } from 'vitest'
import { zcase, GROUPS } from './zo2'
it('zscan 0', async () => { for (const [n, e] of GROUPS[0]) await zcase(n, e) }, 3600000)
