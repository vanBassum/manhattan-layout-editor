import { it } from 'vitest'
import fs from 'node:fs'
import { climb } from './bbo'
import { S } from './tr'
it('opt2 5', () => climb('t5', JSON.parse(fs.readFileSync(`${S}/bb_starts2.json`, 'utf8'))[5], {}, 'bb_opt2.jsonl'), 7200000)
