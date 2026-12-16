import { it } from 'vitest'
import { zcase, GROUPS } from './zo2'
it('zscan 2', async () => { for (const [n, e] of GROUPS[2]) await zcase(n, e) }, 3600000)
