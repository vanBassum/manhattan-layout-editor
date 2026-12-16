import { it } from 'vitest'
import { evalVals } from './tr'
it('cv F', () => evalVals('F', { R6: '330', C3: '15p', C8: '1.5p' }), 3600000)
