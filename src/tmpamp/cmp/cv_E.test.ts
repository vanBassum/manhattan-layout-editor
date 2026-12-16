import { it } from 'vitest'
import { evalVals } from './tr'
it('cv E', () => evalVals('E', { R6: '330', C3: '12p', C8: '1.5p' }), 3600000)
