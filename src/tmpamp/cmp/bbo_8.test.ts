import { it } from 'vitest'
import fs from 'node:fs'
import { climb } from './bbo'
import { S } from './tr'
it('opt2 8', () => climb('t8', JSON.parse(fs.readFileSync(`${S}/bb_starts2.json`, 'utf8'))[8], {}, 'bb_opt2.jsonl'), 7200000)
