import { it } from 'vitest'
import { evalVals } from './tr'
it('cv A', () => evalVals('A', { R6: '1k', C3: '22p', C8: '2.2p' }), 3600000)
