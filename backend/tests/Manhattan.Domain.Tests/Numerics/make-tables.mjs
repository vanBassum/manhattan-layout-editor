// The JS built-ins that Numerics ports, as Node computes them, in the golden format (WP plan §3.2).
//
//   node make-tables.mjs                          rewrites Tables/<fn>.jsonl from the edge cases below
//   node make-tables.mjs --random N --seed S --fn F   writes N random cases of F to stdout
//
// The tables are committed; the random cases are made while the tests run (NumericsRandomTests).

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ch = (...codes) => String.fromCodePoint(...codes)

const collator = new Intl.Collator('en', { numeric: true })

const FUNCTIONS = {
  'Math.round': (x) => Math.round(x),
  String: (x) => String(x),
  Number: (s) => Number(s),
  parseFloat: (s) => parseFloat(s),
  'Math.hypot': (...xs) => Math.hypot(...xs),
  'Intl.Collator': (a, b) => Math.sign(collator.compare(a, b)),
  toLowerCase: (s) => s.toLowerCase(),
}

const POWERS_OF_TEN = Array.from({ length: 51 }, (_, i) => Number(`1e${i - 25}`))

const NUMBERS = [
  0, -0, NaN, Infinity, -Infinity,
  0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 0.4, -0.4, 0.6, -0.6,
  0.49999999999999994, -0.49999999999999994, -0.5000000000000001, 0.5000000000000001,
  2 ** 52, -(2 ** 52), 2 ** 52 + 1, 2 ** 53, 2 ** 53 + 2, -(2 ** 53),
  4503599627370495.5, -4503599627370495.5,
  1e-7, 1.234e-7, 0.000001, 0.000001234, 0.00001, 1e21, 1.5e21, 1e20, 123e20, 1000000000000000,
  123456789012345680000, 5e-324, -5e-324, Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_SAFE_INTEGER,
  0.1 + 0.2, 1 / 3, 2 / 3, 4.35, 1.005, 12.345, -12.345, 100, 255, 1e300, -1e300,
  ...POWERS_OF_TEN,
]

const SPACES = [ch(0x09), ch(0x0a), ch(0x0b), ch(0x0c), ch(0x0d), ' ', ch(0xa0), ch(0x1680), ch(0x2000), ch(0x2003),
  ch(0x200a), ch(0x2028), ch(0x2029), ch(0x202f), ch(0x205f), ch(0x3000), ch(0xfeff), ch(0x85), ch(0x180e), ch(0x200b)]

const NUMBER_STRINGS = [
  '', ' ', ' 12 ', '12', '-12', '+12', '0', '-0', '+0', '00012', '0.0000001', '1e3', '1E3', '1e+3', '1e-3', '1e',
  '1e+', '.5', '5.', '.', '+', '-', '+.5', '-.5e3', '0x10', '0X1f', '0x', '-0x10', '+0x10', '0x1fffffffffffff1',
  '0o17', '0O17', '0o8', '0b101', '0B2', 'Infinity', '-Infinity', '+Infinity', 'infinity', 'INFINITY', 'NaN',
  '4k7', '12px', '1.5.3', '1_000', '1,5', 'e5', 'Infinityx', '+-1', '--1', '1e400', '-1e400', '1e-400',
  '0.1', '123456789012345678901234567890', '9007199254740993', '1.7976931348623159e308', '2.4703282292062328e-324',
  ...SPACES.map((s) => `${s}5${s}`),
  `${ch(0x0661)}${ch(0x0662)}`, `${ch(0xff11)}`,
]

const HYPOT_ARGS = [
  [], [0], [-0], [-0, -0], [0, -0], [3, 4], [-3, -4], [3, 4, 12], [1, 1], [1, 1, 1], [0.1, 0.2], [-3],
  [NaN], [NaN, 1], [NaN, Infinity], [Infinity, NaN], [-Infinity, NaN], [1e308, 1e308], [1e-200, 1e-200],
  [5e-324, 5e-324], [Number.MAX_VALUE, 1], [1e154, 1e154], [2 ** 52, 1], [0.5, 0.5, 0.5, 0.5],
]

const COLLATOR_PAIRS = [
  ['02', '2'], ['1', '01'], ['a', 'A'], ['A', 'a'], ['R1', 'R10'], ['R2', 'R10'], ['R10', 'R9'], ['Q1', 'q1'],
  ['_a', '-a'], ['a.b', 'a~b'], ['a+b', 'a/b'], ['+5V', '-5V'], ['/x', '.x'], ['', 'a'], ['', ''], ['GND', 'gnd'],
  ['10', '9'], ['a1b2', 'a1b10'], ['N$1', 'N$10'], ['Net-(R1-Pad1)', 'Net-(R1-Pad2)'],
  ['123456789012345678901', '123456789012345678902'], ['9007199254740993', '9007199254740992'],
  [ch(0x0663), '3'], [`R${ch(0x0661)}${ch(0x0660)}`, 'R2'], ['a b', 'ab'], ['ab', 'a b'], ['é', 'e'], ['e', 'f'],
]

const LOWER_CASE_STRINGS = [
  '', 'ABC', 'abc', 'R1', 'GND', 'Net-(Q1-C)', 'I', ch(0x130), `${ch(0x130)}stanbul`, ch(0x3a3), `${ch(0x391)}${ch(0x3a3)}`,
  `${ch(0x39f, 0x394, 0x39f, 0x3a3)}`, ch(0x1e9e), ch(0x2126), ch(0x212a), `${ch(0xc0)}${ch(0xc9)}${ch(0xce)}`, ch(0x10400),
]

function tableCases(fn) {
  switch (fn) {
    case 'Math.round':
    case 'String':
      return NUMBERS.map((x) => [x])
    case 'Number':
    case 'parseFloat':
      return NUMBER_STRINGS.map((s) => [s])
    case 'Math.hypot':
      return HYPOT_ARGS
    case 'Intl.Collator':
      return COLLATOR_PAIRS
    case 'toLowerCase':
      return LOWER_CASE_STRINGS.map((s) => [s])
  }
  throw new Error(`unknown function ${fn}`)
}

// mulberry32: small, seeded and the same on every machine.
function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randomCases(fn, count, seed) {
  const next = random(seed)
  const int = (n) => Math.floor(next() * n)
  const pick = (xs) => xs[int(xs.length)]
  const bits = new DataView(new ArrayBuffer(8))
  const anyDouble = () => {
    bits.setUint32(0, Math.floor(next() * 4294967296))
    bits.setUint32(4, Math.floor(next() * 4294967296))
    return bits.getFloat64(0)
  }
  const double = () => {
    switch (int(4)) {
      case 0: return anyDouble()
      case 1: return (next() - 0.5) * 2e6
      case 2: return (int(2000001) - 1000000) / 2
      default: return (int(200001) - 100000) / 100
    }
  }
  const stringOf = (alphabet, maxLength) => Array.from({ length: int(maxLength + 1) }, () => pick(alphabet)).join('')
  const numberString = () => {
    if (int(2) === 0) return String(double())
    return stringOf(['0', '1', '5', '9', '.', 'e', 'E', '+', '-', 'x', 'b', 'o', ' ', 'I', 'n', 'f', 'a', ch(0xa0)], 8)
  }
  const label = () => stringOf(['a', 'A', 'b', 'B', 'r', 'R', '0', '1', '2', '9', '_', '-', '+', '.', '/', '~', ' ', ch(0x0663)], 6)
  const text = () => stringOf(['A', 'z', 'I', 'i', 'Q', '1', '-', ch(0x130), ch(0x3a3), ch(0xc9), ch(0x212a), ' '], 6)

  const cases = []
  for (let i = 0; i < count; i++) {
    switch (fn) {
      case 'Math.round':
      case 'String':
        cases.push([double()])
        break
      case 'Number':
      case 'parseFloat':
        cases.push([numberString()])
        break
      case 'Math.hypot':
        cases.push(Array.from({ length: 2 + int(2) }, double))
        break
      case 'Intl.Collator':
        cases.push([label(), label()])
        break
      case 'toLowerCase':
        cases.push([text()])
        break
      default:
        throw new Error(`unknown function ${fn}`)
    }
  }
  return cases
}

function encode(value) {
  if (typeof value === 'number' && (Object.is(value, -0) || !Number.isFinite(value)))
    return { $n: Object.is(value, -0) ? '-0' : String(value) }
  if (Array.isArray(value)) return value.map(encode)
  return value
}

function caseLine(fn, src, index, args) {
  const id = `${fn}#${String(index + 1).padStart(4, '0')}`
  return JSON.stringify({ id, src, args: encode(args), ok: encode(FUNCTIONS[fn](...args)) })
}

const argv = process.argv.slice(2)
const option = (name) => {
  const at = argv.indexOf(name)
  return at < 0 ? undefined : argv[at + 1]
}

if (argv.includes('--random')) {
  const fn = option('--fn')
  const seed = Number(option('--seed') ?? '1')
  const cases = randomCases(fn, Number(option('--random')), seed)
  const src = `gen:seed=${seed}`
  let chunk = []
  cases.forEach((args, i) => {
    chunk.push(caseLine(fn, src, i, args))
    if (chunk.length === 10000) {
      process.stdout.write(chunk.join('\n') + '\n')
      chunk = []
    }
  })
  process.stdout.write(chunk.length > 0 ? chunk.join('\n') + '\n' : '')
} else {
  const tables = join(dirname(fileURLToPath(import.meta.url)), 'Tables')
  mkdirSync(tables, { recursive: true })
  for (const fn of Object.keys(FUNCTIONS)) {
    const lines = tableCases(fn).map((args, i) => caseLine(fn, 'node:make-tables.mjs', i, args))
    writeFileSync(join(tables, `${fn}.jsonl`), lines.join('\n') + '\n')
  }
}
