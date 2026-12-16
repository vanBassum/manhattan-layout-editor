import { it } from 'vitest'
import { evalVals } from './tr'
it('cv H', () => evalVals('H', { R6: '330', C3: '10p', C8: '1.5p' }), 3600000)
