import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRegex } from '../regex/useRegex'
import type { ReactNode } from 'react'
import type { Match, MatchResult } from '../regex/match'
import { Notice, PageTitle, Panel, PatternEditor } from '../ui'
import { useWorkspace } from '../workspace'
import styles from '../ui.module.css'

function highlightedText(text: string, matches: Match[]) {
  const edges = new Map<number, { match: number; group: number; empty: number }>()
  function add(start: number, end: number, type: 'match' | 'group') {
    function edge(at: number) {
      if (!edges.has(at)) edges.set(at, { match: 0, group: 0, empty: 0 })
      return edges.get(at)!
    }
    if (start === end) {
      if (type === 'match') edge(start).empty++
    } else {
      edge(start)[type]++
      edge(end)[type]--
    }
  }
  for (const match of matches) {
    add(match.start, match.end, 'match')
    for (const group of match.groups) {
      if (group.range && /^\d+$/.test(group.name)) add(...group.range, 'group')
    }
  }
  let previous = 0
  let activeMatch = 0
  let activeGroup = 0
  const parts: ReactNode[] = []
  for (const [at, edge] of [...edges].sort(([a], [b]) => a - b)) {
    const value = text.slice(previous, at)
    const groupDepth = Math.min(activeGroup, 3)
    const piece = activeGroup ? (
      <mark data-depth={groupDepth}>{value}</mark>
    ) : activeMatch ? (
      <mark>{value}</mark>
    ) : (
      value
    )
    previous = at
    activeMatch += edge.match
    activeGroup += edge.group
    parts.push(
      <Fragment key={at}>
        {piece}
        {edge.empty > 0 && (
          <span className={styles.zero} title="Пустое совпадение" aria-label="Пустое совпадение" />
        )}
      </Fragment>,
    )
  }
  return [...parts, text.slice(previous)]
}

export function Tester() {
  const { pattern, flags, text, replace, replacement, updateTester, link } = useWorkspace()
  const [copy, setCopy] = useState('')
  const { result, pending, error } = useRegex<MatchResult>({
    kind: 'match',
    pattern,
    flags,
    text,
    replacement: replace ? replacement : undefined,
  })
  const matches = result?.matches ?? []

  async function share() {
    try {
      await navigator.clipboard.writeText(new URL(link('/'), window.location.origin).href)
      setCopy('Ссылка скопирована')
    } catch {
      setCopy('Не удалось скопировать ссылку')
    }
  }

  return (
    <>
      <div className={styles.heroRow}>
        <PageTitle
          tag="Рабочая область"
          title="Тестер выражений"
          description="Проверяйте паттерны на своём тексте и разбирайте каждое совпадение."
        />
        <button onClick={share}>Скопировать ссылку</button>
      </div>
      {copy && <Notice>{copy}</Notice>}
      <PatternEditor invalid={!!error} />
      {error && <Notice error>{error}</Notice>}
      <div className={styles.workspaceGrid}>
        <Panel
          title="Тестовый текст"
          action={<span className={styles.muted}>{text.length} симв.</span>}
        >
          <textarea
            className={styles.textInput}
            aria-label="Тестовый текст"
            value={text}
            spellCheck={false}
            placeholder="Введите текст для поиска"
            onChange={(event) => updateTester({ text: event.target.value })}
          />
        </Panel>
        <Panel
          title="Подсветка совпадений"
          action={<span className={styles.count}>{matches.length} найдено</span>}
        >
          {text || matches.length ? (
            <pre className={styles.preview} aria-label="Текст с подсветкой совпадений">
              {highlightedText(text, matches)}
            </pre>
          ) : (
            <Notice>Здесь появится текст с подсветкой.</Notice>
          )}
          <div className={styles.previewLegend}>
            <span>Совпадение</span>
            <span>Группа захвата</span>
          </div>
        </Panel>
      </div>
      <Panel
        title="Результаты"
        action={
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={replace}
              onChange={(event) => updateTester({ replace: event.target.checked })}
            />
            Режим замены
          </label>
        }
      >
        {replace && (
          <div className={styles.panelBody}>
            <label className={styles.field}>
              Строка замены
              <input
                value={replacement}
                onChange={(event) => updateTester({ replacement: event.target.value })}
              />
            </label>
            <p className={styles.muted}>
              Подстановки: <code>{'$1…$9, $<name>, $&'}</code>
            </p>
            {result && (
              <>
                <h3>Предпросмотр замены</h3>
                <pre className={styles.output}>{result.replacement || '∅'}</pre>
              </>
            )}
          </div>
        )}
        {pending ? (
          <Notice>Выполняется поиск…</Notice>
        ) : !error && !matches.length ? (
          <Notice>Совпадений нет.</Notice>
        ) : null}
        {!!matches.length && (
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Совпадение</th>
                  <th>Начало</th>
                  <th>Конец</th>
                  <th>Группы захвата</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((match, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>
                      <code>{match.value || '∅'}</code>
                    </td>
                    <td>{match.start}</td>
                    <td>{match.end}</td>
                    <td>
                      {match.groups.length
                        ? match.groups.map((group) => (
                            <span className={styles.capture} key={group.name}>
                              <strong>{group.name}</strong>{' '}
                              <code>{group.value === undefined ? '—' : group.value || '∅'}</code>
                            </span>
                          ))
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className={styles.actions}>
        <Link to={link('/visualize')}>Открыть диаграмму</Link>
        <Link to={link('/generate')}>Сгенерировать строки</Link>
      </div>
    </>
  )
}
