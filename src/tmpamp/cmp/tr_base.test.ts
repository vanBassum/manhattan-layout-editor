import { it } from 'vitest'
import { evaluate, CASES } from './tr'
it('base', () => evaluate('base', CASES['base']), 3600000)
