import { parsePattern } from './parser'
import type { Ast } from './parser'

export interface Generated {
  rows: { value: string; valid: boolean }[]
  warnings: string[]
}

const alphabet = Array.from(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-.,!@#$%&*+/?=:;()[]{}<>\t\n\rАБВабвёжЯяΩ中漢🙂😀',
)
const unsupported = new Map([
  ['anchor', 'якоря'],
  ['assertion', 'проверки окружения'],
  ['reference', 'обратные ссылки'],
  ['property', 'свойства Unicode'],
])
const pick = <T>(values: T[]): T => values[Math.floor(Math.random() * values.length)]

function candidates(node: Ast, flags: string) {
  const pattern = new RegExp(`^(?:${node.raw})$`, flags)
  const pool = new Set(alphabet)
  const tokens =
    node.raw.match(
      /\\(?:u\{[\da-fA-F]+\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|c[a-zA-Z]|[\s\S])|[\s\S]/gu,
    ) ?? []
  for (const token of tokens) {
    try {
      if ('[]^-'.includes(token)) continue
      pool.add(decodeEscape(token))
    } catch {
      /* Служебные элементы класса обрабатываются выражением целиком. */
    }
  }
  const found = [...pool].filter((value) => pattern.exec(value)?.[0] === value)
  if (found.length) return found
  const max = flags.includes('u') ? 0x10ffff : 0xffff
  for (let code = 0; code <= max && found.length < 24; code++) {
    const value = String.fromCodePoint(code)
    if (pattern.exec(value)?.[0] === value) found.push(value)
  }
  return found
}

function decodeEscape(raw: string): string {
  if (/^\\[0-7]{1,3}$/.test(raw)) return String.fromCharCode(parseInt(raw.slice(1), 8))
  const hex = /^\\(?:x([\da-f]{2})|u([\da-f]{4})|u\{([\da-f]+)\})$/i.exec(raw)
  if (hex) return String.fromCodePoint(parseInt(hex[1] ?? hex[2] ?? hex[3], 16))
  if (/^\\u[\da-f]{4}\\u[\da-f]{4}$/i.test(raw)) {
    return decodeEscape(raw.slice(0, 6)) + decodeEscape(raw.slice(6))
  }
  if (/^\\c[a-z]$/i.test(raw)) return String.fromCharCode(raw.toUpperCase().charCodeAt(2) % 32)
  const escapes: Record<string, string> = {
    n: '\n',
    r: '\r',
    t: '\t',
    f: '\f',
    v: '\v',
    '0': '\0',
    b: '\b',
  }
  return raw.startsWith('\\') ? (escapes[raw.slice(1)] ?? raw.slice(1)) : raw
}

/**
 * Генерирует от 1 до 100 строк обходом АСД и проверяет каждую через RegExp.
 * @param limit Верхняя граница открытых повторений. Для {n,} минимум n сохраняется.
 */
export function generateStrings(
  source: string,
  flags: string,
  count: number,
  limit: number,
): Generated {
  if (!Number.isInteger(count) || count < 1 || count > 100)
    throw new Error('Количество строк должно быть от 1 до 100.')
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new Error('Граница повторений должна быть положительным целым числом.')
  const tree = parsePattern(source, flags)
  const pureFlags = flags.replace(/[gy]/g, '')
  const check = new RegExp(source, flags.replace(/g/g, ''))
  const warnings = new Set<string>()
  const samples = new Map<Ast, string[]>()

  function prepare(node: Ast) {
    const warning = unsupported.get(node.kind)
    if (warning) warnings.add(warning)
    if (node.kind === 'dot' || node.kind === 'class') {
      if (pureFlags.includes('u') && /\\[pP]\{/.test(node.raw)) warnings.add('свойства Unicode')
      samples.set(node, candidates(node, pureFlags))
    }
    node.children.forEach(prepare)
  }

  let budget = 0
  function emit(node: Ast): string | null {
    if (--budget < 0)
      throw new Error('Превышен допустимый размер строки или число операций генерации.')
    switch (node.kind) {
      case 'sequence': {
        let value = ''
        for (const child of node.children) {
          const part = emit(child)
          if (part === null) return null
          value += part
        }
        return value
      }
      case 'choice':
        return emit(pick(node.children))
      case 'group':
        return emit(node.children[0])
      case 'literal':
      case 'escape':
        return decodeEscape(node.raw)
      case 'dot':
      case 'class': {
        const pool = samples.get(node)!
        return pool.length ? pick(pool) : null
      }
      case 'repeat': {
        const { min, max } = node.quantifier!
        if (min > budget)
          throw new Error('Превышен допустимый размер строки или число операций генерации.')
        const ceiling = Math.min(max ?? Math.max(min, limit), budget)
        const times = min + Math.floor(Math.random() * (ceiling - min + 1))
        let value = ''
        for (let index = 0; index < times; index++) {
          const part = emit(node.children[0])
          if (part === null) return null
          value += part
        }
        return value
      }
      default:
        return ''
    }
  }

  prepare(tree)
  const rows: Generated['rows'] = []
  for (let index = 0; index < count; index++) {
    let candidate: Generated['rows'][number] | undefined
    for (let attempt = 0; attempt < 30; attempt++) {
      budget = 20_000
      const value = emit(tree)
      if (value === null) continue
      check.lastIndex = 0
      candidate = { value, valid: check.test(value) }
      if (candidate.valid) break
    }
    if (candidate) rows.push(candidate)
  }
  return { rows, warnings: [...warnings] }
}
