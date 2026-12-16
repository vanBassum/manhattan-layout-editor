import { it } from 'vitest'
import { zcase, GROUPS } from './zo2'
it('zscan 1', async () => { for (const [n, e] of GROUPS[1]) await zcase(n, e) }, 3600000)
