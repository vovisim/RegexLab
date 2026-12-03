import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRegex } from '../regex/useRegex'
import type { MatchResult } from '../regex/match'
import { Notice, PageTitle, Panel } from '../ui'
import { useWorkspace } from '../workspace'
import styles from '../ui.module.css'

type Example = [syntax: string, description: string, pattern: string, text: string, flags?: string]
const entries: [string, Example[]][] = [
  [
    'Классы символов',
    [
      ['.', 'Любой символ, кроме перевода строки без флага s.', 'a.c', 'abc axc ac'],
      ['[abc] [a-z]', 'Один символ из набора или диапазона.', '[a-c]+', 'abc def cab'],
      ['[^abc]', 'Один символ вне набора.', '[^abc ]+', 'abc def cab'],
      [String.raw`\d \D`, 'Цифра и любой другой символ.', String.raw`\d+`, 'Лот 52, ряд 8'],
      [
        String.raw`\w \W`,
        'Буква ASCII, цифра или подчёркивание и их отрицание.',
        String.raw`\w+`,
        'key_2 = 42',
      ],
      [String.raw`\s \S`, 'Пробельный и непробельный символ.', String.raw`\S+`, 'A B\tC'],
    ],
  ],
  [
    'Кванторы',
    [
      ['* + ?', 'Ноль или больше, один или больше, ноль или один раз.', 'ab+', 'a ab abbb'],
      [
        '{n} {n,} {n,m}',
        'Точное, минимальное или ограниченное число повторений.',
        String.raw`\d{2,4}`,
        '1, 23, 4567',
      ],
      [
        '*? +? ?? {n,m}?',
        'Ленивый квантор начинает с минимального числа повторений.',
        '<.*?>',
        '<a> <b>',
      ],
    ],
  ],
  [
    'Группы и альтернативы',
    [
      ['(…) (?:…)', 'Группа захвата или группировка без захвата.', '(cat)(?:s)?', 'cat cats'],
      ['(?<name>…)', 'Группа захвата с именем.', '(?<word>[a-z]+)', 'red blue'],
      ['a|b', 'Одна из альтернатив.', 'red|blue', 'green red blue'],
      [
        String.raw`\1 \k<name>`,
        'Повторяет текст ранее захваченной группы.',
        String.raw`(?<word>\w+) \k<word>`,
        'yes yes no',
      ],
    ],
  ],
  [
    'Якоря',
    [
      ['^ $', 'Начало и конец текста, а с флагом m — строки.', '^б.*$', 'бета\nальфа\nбанан', 'gm'],
      [
        String.raw`\b \B`,
        'Граница слова и позиция вне границы слова.',
        String.raw`\bcat\b`,
        'cat cats bobcat',
      ],
    ],
  ],
  [
    'Опережающие и ретроспективные проверки',
    [
      [
        '(?=…) (?!…)',
        'Проверяют, что справа есть или отсутствует выражение.',
        String.raw`\d+(?= кг)`,
        '5 кг, 12 м',
      ],
      [
        '(?<=…) (?<!…)',
        'Проверяют, что слева есть или отсутствует выражение.',
        String.raw`(?<=₽)\d+`,
        '₽120, €95',
      ],
    ],
  ],
  [
    'Флаги',
    [
      ['g', 'Ищет все совпадения.', 'a', 'a aa', 'g'],
      ['i', 'Игнорирует регистр.', 'lab', 'Lab LAB lab', 'gi'],
      ['m', 'Разрешает якорям ^ и $ работать по строкам.', '^A', 'A\nB\nA', 'gm'],
      ['s', 'Разрешает точке находить переводы строк.', 'A.B', 'A\nB', 'gs'],
      ['u', 'Учитывает кодовые точки Unicode.', String.raw`\u{1F642}`, '🙂 text 😀', 'gu'],
      ['y', 'Ищет только с текущей позиции RegExp, начиная с нуля.', 'a', 'a b a', 'gy'],
    ],
  ],
  [
    'Escape-последовательности',
    [
      [
        String.raw`\. \+ \\ `,
        'Снимает специальное значение метасимвола.',
        String.raw`\.`,
        'a.b c.d',
      ],
      [
        String.raw`\n \r \t`,
        'Перевод строки, возврат каретки и табуляция.',
        String.raw`\t`,
        'A\tB',
      ],
      [
        String.raw`\xNN \uNNNN \u{…}`,
        'Символ, заданный шестнадцатеричным кодом.',
        String.raw`\u0041`,
        'A a B',
      ],
    ],
  ],
]

export function Guide() {
  const { link } = useWorkspace()
  const [search, setSearch] = useState('')
  const [example, setExample] = useState<Example>(entries[0][1][0])
  const [text, setText] = useState(example[3])
  const exampleInput = useRef<HTMLTextAreaElement>(null)
  const [, , pattern, , flags = 'g'] = example
  const { result, error, pending } = useRegex<MatchResult>({ kind: 'match', pattern, flags, text })
  const sections = entries
    .map(([group, examples]) => ({
      group,
      examples: examples.filter((item) =>
        [group, ...item]
          .join(' ')
          .toLocaleLowerCase('ru')
          .includes(search.trim().toLocaleLowerCase('ru')),
      ),
    }))
    .filter((section) => section.examples.length)

  return (
    <>
      <PageTitle
        tag="Синтаксис ECMAScript"
        title="Справочник"
        description="Найдите нужную конструкцию и проверьте её на примере."
      />
      <label className={styles.field}>
        Поиск по справочнику
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Например, кванторы или Unicode"
        />
      </label>
      <Panel
        title="Проверка примера"
        action={
          <Link className={styles.button} to={link('/', pattern, flags, text)}>
            Открыть в тестере
          </Link>
        }
      >
        <div className={styles.panelBody}>
          <code className={styles.patternCode}>
            /{pattern}/{flags}
          </code>
          <label className={styles.field}>
            Текст примера
            <textarea
              ref={exampleInput}
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          {pending && <Notice>Выполняется проверка…</Notice>}
          {error && <Notice error>{error}</Notice>}
          {result && (
            <Notice>
              {result.matches.length
                ? `Найдено: ${result.matches.length}. ${result.matches.map((match) => JSON.stringify(match.value)).join(', ')}`
                : 'Совпадений нет.'}
            </Notice>
          )}
        </div>
      </Panel>
      {!sections.length && <Notice>Конструкции по запросу не найдены.</Notice>}
      {sections.map(({ group, examples }) => (
        <Panel key={group} title={group}>
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>Конструкция</th>
                  <th>Описание</th>
                  <th>Пример</th>
                  <th>Действие</th>
                </tr>
              </thead>
              <tbody>
                {examples.map((item) => (
                  <tr key={item[0]}>
                    <td>
                      <code>{item[0]}</code>
                    </td>
                    <td>{item[1]}</td>
                    <td>
                      <code>{item[2]}</code>
                    </td>
                    <td>
                      <button
                        aria-label={`Проверить ${item[0]}`}
                        aria-pressed={example === item}
                        onClick={() => {
                          setExample(item)
                          setText(item[3])
                          exampleInput.current?.focus()
                        }}
                      >
                        Проверить
                      </button>
                      <Link
                        className={styles.button}
                        to={link('/', item[2], item[4] ?? 'g', item[3])}
                      >
                        Тестер
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ))}
    </>
  )
}
