export type NodeKind =
  | 'sequence'
  | 'choice'
  | 'literal'
  | 'class'
  | 'dot'
  | 'escape'
  | 'group'
  | 'repeat'
  | 'anchor'
  | 'assertion'
  | 'reference'
  | 'property'

export interface Ast {
  kind: NodeKind
  start: number
  end: number
  raw: string
  children: Ast[]
  quantifier?: { min: number; max: number | null; lazy: boolean; raw: string }
  name?: string
  groupType?: string
}

export class ParseError extends Error {
  position: number

  constructor(message: string, position: number) {
    super(message)
    this.position = position
  }
}

/**
 * Разбирает ECMAScript-паттерн в дерево с диапазонами UTF-16 [start, end).
 * @throws {ParseError} Если синтаксис неверен или превышена глубина вложенности.
 */
export function parsePattern(source: string, flags = ''): Ast {
  let index = 0
  const unicode = flags.includes('u')
  const groups = [
    ...source.matchAll(/\\[\s\S]|\[(?:\\[\s\S]|[^\]\\])*\]|\((?:\?<(?=[^=!])|(?!\?))/g),
  ].filter(([token]) => token.startsWith('('))
  const hasNamed = groups.some(([token]) => token === '(?<')
  const make = (kind: NodeKind, start: number, children: Ast[] = []): Ast => ({
    kind,
    start,
    end: index,
    raw: source.slice(start, index),
    children,
  })
  const fail = (message: string, position = index): never => {
    throw new ParseError(message, position)
  }

  function escapeEnd(inClass = false) {
    index++
    if (index >= source.length) fail('Незавершённая escape-последовательность', index - 1)
    const rest = source.slice(index)
    const extended = /^(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|c[a-zA-Z])/.exec(rest)
    const unicodeExtended = unicode ? /^(?:u\{[\da-fA-F]+\}|[pP]\{[^}]*\})/.exec(rest) : null
    const named = !inClass && (unicode || hasNamed) ? /^k<[^>]+>/.exec(rest) : null
    const digits = !inClass ? /^[1-9]\d*/.exec(rest) : null
    const reference = digits && (unicode || Number(digits[0]) <= groups.length) ? digits : null
    const octal = unicode ? null : /^(?:[0-3][0-7]{0,2}|[4-7][0-7]?)/.exec(rest)
    index += (unicodeExtended || extended || named || reference || octal)?.[0].length ?? 1
    if (unicode && /^u[\da-f]{4}$/i.test(extended?.[0] ?? '')) {
      const first = Number.parseInt(extended![0].slice(1), 16)
      const second = /^\\u([\da-f]{4})/i.exec(source.slice(index))
      const code = second ? Number.parseInt(second[1], 16) : 0
      if (first >= 0xd800 && first <= 0xdbff && code >= 0xdc00 && code <= 0xdfff) index += 6
    }
    return !!(named || reference)
  }

  function atom(depth: number): Ast {
    const start = index
    const char = source[index]
    if (char === '\\') {
      const reference = escapeEnd()
      const raw = source.slice(start, index)
      if (/^\\[bB]$/.test(raw)) return make('anchor', start)
      if (reference) return make('reference', start)
      if (/^\\[pP]\{/.test(raw)) return make('property', start)
      if (/^\\[dDwWsS]$/.test(raw)) return make('class', start)
      return make('escape', start)
    }
    index++
    if (char === '[') {
      while (index < source.length && source[index] !== ']') {
        if (source[index] === '\\') escapeEnd(true)
        else index++
      }
      if (index === source.length) fail('Незакрытый класс символов', start)
      index++
      const node = make('class', start)
      try {
        new RegExp(node.raw, unicode ? 'u' : '')
      } catch {
        fail('Некорректный класс символов', start)
      }
      return node
    }
    if (char === '(') {
      if (depth >= 100) fail('Слишком много вложенных групп', start)
      let groupType = 'capture'
      let name: string | undefined
      if (source[index] === '?') {
        const prefix = /^(?:\?(?:<=|<!|=|!|:)|\?<([^>]+)>)/.exec(source.slice(index))
        if (!prefix) return fail('Неизвестный тип группы', index)
        index += prefix[0].length
        name = prefix[1]
        groupType = name ? 'named' : prefix[0]
      }
      const child = expression(depth + 1)
      if (source[index] !== ')') fail('Незакрытая группа', start)
      index++
      const kind = ['?=', '?!', '?<=', '?<!'].includes(groupType) ? 'assertion' : 'group'
      return { ...make(kind, start, [child]), groupType, name }
    }
    if (char === '^' || char === '$') return make('anchor', start)
    if (char === '.') return make('dot', start)
    if (/[*+?]/.test(char) || (char === '{' && /^\{\d+(?:,\d*)?\}/.test(source.slice(start)))) {
      fail('У квантора отсутствует выражение', start)
    }
    if (unicode && (source.codePointAt(start) ?? 0) > 0xffff) index++
    return make('literal', start)
  }

  function term(depth: number): Ast {
    const child = atom(depth)
    const start = index
    const token = /^(?:[*+?]|\{(\d+)(?:(,)(\d*))?\})/.exec(source.slice(index))
    if (!token) return child
    const mark = token[0]
    const min = mark === '*' || mark === '?' ? 0 : mark === '+' ? 1 : Number(token[1])
    const max =
      mark === '?'
        ? 1
        : mark === '*' || mark === '+'
          ? null
          : !token[2]
            ? min
            : token[3]
              ? Number(token[3])
              : null
    if (max !== null && min > max) fail('Нижняя граница больше верхней', start)
    if (
      child.kind === 'anchor' ||
      (child.kind === 'assertion' && (unicode || child.groupType?.startsWith('?<')))
    ) {
      fail('Этот узел нельзя повторять', start)
    }
    index += mark.length
    const lazy = source[index] === '?'
    if (lazy) index++
    return {
      ...make('repeat', child.start, [child]),
      quantifier: { min, max, lazy, raw: source.slice(start, index) },
    }
  }

  function expression(depth: number): Ast {
    const start = index
    const choices: Ast[] = []
    while (true) {
      const branchStart = index
      const children: Ast[] = []
      while (index < source.length && source[index] !== ')' && source[index] !== '|')
        children.push(term(depth))
      choices.push(make('sequence', branchStart, children))
      if (source[index] !== '|') break
      index++
    }
    return choices.length === 1 ? choices[0] : make('choice', start, choices)
  }

  const tree = expression(0)
  if (index < source.length) fail('Лишняя закрывающая скобка')
  try {
    new RegExp(source, flags)
  } catch (error) {
    const detail =
      error instanceof Error ? error.message.replace(/^.*: /, '') : 'Некорректное выражение'
    const suspect = /\\(?:k<[^>]*>|[^dDwWsSbB])|\(\?</.exec(source)
    fail(detail, suspect?.index ?? 0)
  }
  return tree
}
