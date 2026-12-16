import { it } from 'vitest'
import { zcase, GROUPS } from './zo2'
it('zscan 4', async () => { for (const [n, e] of GROUPS[4]) await zcase(n, e) }, 3600000)
