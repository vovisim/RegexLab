import { describe, expect, it } from 'vitest'
import { generateStrings } from '../src/regex/generator'
import { matchText } from '../src/regex/match'
import { parsePattern, ParseError } from '../src/regex/parser'
import type { Ast, NodeKind } from '../src/regex/parser'
import { railroad } from '../src/regex/railroad'

function all(node: Ast, kind: NodeKind): Ast[] {
  return [
    ...(node.kind === kind ? [node] : []),
    ...node.children.flatMap((child) => all(child, kind)),
  ]
}

describe('parsePattern', () => {
  it('строит дерево альтернатив и сохраняет исходные диапазоны', () => {
    const source = String.raw`(?<code>[A-Z]+?)-(\d{2,4})|(?:NA)?`
    const tree = parsePattern(source)
    expect(tree.kind).toBe('choice')
    expect(tree.children).toHaveLength(2)
    expect(all(tree, 'group').map(({ groupType, name }) => [groupType, name])).toEqual([
      ['named', 'code'],
      ['capture', undefined],
      ['?:', undefined],
    ])
    expect(all(tree, 'repeat').map(({ quantifier }) => quantifier)).toEqual([
      { min: 1, max: null, lazy: true, raw: '+?' },
      { min: 2, max: 4, lazy: false, raw: '{2,4}' },
      { min: 0, max: 1, lazy: false, raw: '?' },
    ])
    for (const kind of ['group', 'repeat', 'class', 'literal'] as const) {
      expect(all(tree, kind).every(({ start, end, raw }) => source.slice(start, end) === raw)).toBe(
        true,
      )
    }
  })

  it('различает проверки окружения, обратные ссылки и якоря', () => {
    const tree = parsePattern(String.raw`^\b(?<x>a)(?=b)(?!c)(?<=d)(?<!e)\1\k<x>\B$`)
    expect(all(tree, 'anchor').map(({ raw }) => raw)).toEqual(['^', '\\b', '\\B', '$'])
    expect(all(tree, 'assertion').map(({ groupType }) => groupType)).toEqual([
      '?=',
      '?!',
      '?<=',
      '?<!',
    ])
    expect(all(tree, 'reference').map(({ raw }) => raw)).toEqual(['\\1', '\\k<x>'])
  })

  it('разбирает классы, escape, Unicode и открытые повторы', () => {
    const tree = parsePattern(
      String.raw`[^\]x]*.\t\x41\u{1F642}🙂\uD83D\uDE00\p{L}\D\W\Sx{2}y{3,}`,
      'u',
    )
    expect(all(tree, 'escape').map(({ raw }) => raw)).toEqual([
      '\\t',
      '\\x41',
      '\\u{1F642}',
      '\\uD83D\\uDE00',
    ])
    expect(all(tree, 'class').map(({ raw }) => raw)).toEqual(['[^\\]x]', '\\D', '\\W', '\\S'])
    expect(all(tree, 'literal').map(({ raw }) => raw)).toContain('🙂')
    expect(all(tree, 'repeat').map(({ quantifier }) => quantifier?.max)).toEqual([null, 2, null])
    expect(all(tree, 'property')).toHaveLength(1)
    expect(all(tree, 'dot')).toHaveLength(1)
  })

  it('различает литеральные escape и ссылки без флага u', () => {
    expect(all(parsePattern(String.raw`\123\8\q\cA\k<x>`), 'reference')).toEqual([])
    expect(all(parsePattern(String.raw`(a)\1`), 'reference')).toHaveLength(1)
    expect(all(parsePattern(String.raw`\07`), 'escape')[0].raw).toBe('\\07')
  })

  it('разбирает пустые последовательности', () => {
    expect(parsePattern('').children).toEqual([])
    expect(parsePattern('|a|').children.map(({ raw }) => raw)).toEqual(['', 'a', ''])
  })

  it.each([
    ['ab(', 2, ''],
    ['a[bc', 1, ''],
    ['abc\\', 3, ''],
    ['a)', 1, ''],
    ['a{4,2}', 1, ''],
    ['a**', 2, ''],
    ['a{2}{4}', 4, ''],
    ['(?foo)', 1, ''],
    ['^[z-a]', 1, ''],
    ['^*', 1, ''],
    ['(?<=a)*', 6, ''],
    ['(?=a)*', 5, 'u'],
    [String.raw`a\q`, 1, 'u'],
    ['('.repeat(101), 100, ''],
  ])('сообщает позицию ошибки для %s', (pattern, position, flags) => {
    try {
      parsePattern(pattern, flags)
      throw new Error('Ожидалась ошибка разбора')
    } catch (error) {
      expect(error).toBeInstanceOf(ParseError)
      expect((error as ParseError).position).toBe(position)
    }
  })
})

describe('generateStrings', () => {
  it('генерирует заданное количество строк для поддерживаемых конструкций', () => {
    const pattern = String.raw`(?<word>[А-Я]{2,3}?)-(?:\d{2}|\w+)[^abc]\s?.\x21\u{1F642}`
    const result = generateStrings(pattern, 'gu', 100, 4)
    expect(result.rows).toHaveLength(100)
    expect(result.warnings).toEqual([])
    expect(
      result.rows.every(({ valid, value }) => valid && new RegExp(pattern, 'u').test(value)),
    ).toBe(true)
  })
  it('ограничивает открытые повторения и сохраняет явный минимум', () => {
    expect(
      generateStrings('a+b{7,}', '', 20, 2).rows.every(({ value }) => /^a{1,2}b{7}$/.test(value)),
    ).toBe(true)
    expect(generateStrings('[]|a', '', 20, 1).rows.every(({ value }) => value === 'a')).toBe(true)
    expect(generateStrings('[]', '', 1, 1).rows).toEqual([])
  })
  it('предупреждает о неподдерживаемых узлах и проверяет результат', () => {
    const result = generateStrings('^(a)\\1(?=b)', '', 1, 4)
    expect(result.warnings).toEqual(['якоря', 'обратные ссылки', 'проверки окружения'])
    expect(result.rows).toEqual([{ value: 'a', valid: false }])
  })
  it('поддерживает legacy escape', () => {
    expect(generateStrings(String.raw`\123\07\cA\8`, '', 1, 5).rows).toEqual([
      { value: 'S\x07\x018', valid: true },
    ])
  })
  it('отклоняет неверные пределы', () => {
    expect(() => generateStrings('a', '', 0, 5)).toThrow()
    expect(() => generateStrings('a', '', 1, 0)).toThrow()
    expect(() => generateStrings('a{100000}', '', 1, 5)).toThrow()
  })
})

describe('matchText', () => {
  it('возвращает диапазоны вложенных групп, имена и предпросмотр замены', () => {
    const result = matchText('(?<word>(a)b)', 'g', '-ab ab', '$2/$<word>/$&')
    expect(result.matches[0]).toEqual({
      value: 'ab',
      start: 1,
      end: 3,
      groups: [
        { name: '1', value: 'ab', range: [1, 3] },
        { name: '2', value: 'a', range: [1, 2] },
        { name: 'word', value: 'ab', range: [1, 3] },
      ],
    })
    expect(result.replacement).toBe('-a/ab/ab a/ab/ab')
  })
  it('соблюдает флаги g, y и Unicode при пустых совпадениях', () => {
    expect(matchText('a', '', 'aaa').matches).toHaveLength(1)
    expect(matchText('a', 'gy', 'aa aa').matches).toHaveLength(2)
    expect(matchText('a', 'y', 'aaa', '_').replacement).toBe('_aa')
    expect(matchText('(?:)', 'gu', '🙂').matches.map(({ start }) => start)).toEqual([0, 2])
  })
})

it('строит схему с разветвлением, обходом и обратной петлёй', () => {
  const diagram = railroad(parsePattern('(?:ab|c)*?d'))
  expect(diagram.width).toBeGreaterThan(150)
  expect(diagram.height).toBeGreaterThan(100)
  expect(diagram.boxes.map(({ label }) => label)).toEqual(['a', 'b', 'c', 'Группа (?:)', '*?', 'd'])
  expect(diagram.wires.some(({ d }) => /v-/.test(d))).toBe(true)
})
