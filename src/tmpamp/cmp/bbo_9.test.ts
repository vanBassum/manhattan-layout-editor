import { it } from 'vitest'
import fs from 'node:fs'
import { climb } from './bbo'
import { S } from './tr'
it('opt2 9', () => climb('t9', JSON.parse(fs.readFileSync(`${S}/bb_starts2.json`, 'utf8'))[9], {}, 'bb_opt2.jsonl'), 7200000)
