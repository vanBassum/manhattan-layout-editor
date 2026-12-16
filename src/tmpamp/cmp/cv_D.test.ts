import { it } from 'vitest'
import { evalVals } from './tr'
it('cv D', () => evalVals('D', { R6: '470', C3: '12p', C8: '1.5p' }), 3600000)
