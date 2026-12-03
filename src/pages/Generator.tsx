import { useState } from 'react'
import type { Generated } from '../regex/generator'
import type { RegexJob } from '../regex/regex.worker'
import { useRegex } from '../regex/useRegex'
import { download } from '../download'
import { Notice, PageTitle, Panel, PatternEditor } from '../ui'
import { useWorkspace } from '../workspace'
import styles from '../ui.module.css'

export function Generator() {
  const { pattern, flags } = useWorkspace()
  const [count, setCount] = useState('10')
  const [limit, setLimit] = useState('5')
  const [job, setJob] = useState<{ attempt: number; input: RegexJob }>()
  const [copy, setCopy] = useState('')
  const active = job?.input.pattern === pattern && job.input.flags === flags ? job : undefined
  const { result, pending, error } = useRegex<Generated>(active?.input ?? null, 0, active?.attempt)
  const output = result?.rows.map(({ value }) => value).join('\n') ?? ''
  return (
    <>
      <PageTitle
        tag="Тестовые данные"
        title="Генератор строк"
        description="Создавайте строки по паттерну и проверяйте их через RegExp."
      />
      <PatternEditor invalid={!!error} />
      <Panel title="Настройки генерации">
        <form
          className={styles.settings}
          onSubmit={(event) => {
            event.preventDefault()
            setCopy('')
            setJob({
              attempt: (job?.attempt ?? 0) + 1,
              input: {
                kind: 'generate',
                pattern,
                flags,
                count: Number(count),
                limit: Number(limit),
              },
            })
          }}
        >
          <label className={styles.field}>
            Количество строк (1–100)
            <input
              type="number"
              min="1"
              max="100"
              required
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Предел для * и +
            <input
              type="number"
              min="1"
              required
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
            />
          </label>
          <button className={styles.primary}>Сгенерировать</button>
        </form>
      </Panel>
      <Panel
        title="Сгенерированные строки"
        action={
          !!result?.rows.length && (
            <div className={styles.actions}>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(output)
                    setCopy('Строки скопированы')
                  } catch {
                    setCopy('Не удалось скопировать строки')
                  }
                }}
              >
                Копировать
              </button>
              <button
                onClick={() => download('regexlab-strings.txt', output, 'text/plain;charset=utf-8')}
              >
                Скачать TXT
              </button>
            </div>
          )
        }
      >
        {copy && <Notice>{copy}</Notice>}
        {pending && <Notice>Генерация строк…</Notice>}
        {error && <Notice error>{error}</Notice>}
        {!result && !pending && !error && (
          <Notice>Результаты появятся после запуска генерации.</Notice>
        )}
        {!!result?.warnings.length && (
          <Notice>
            Генератор обрабатывает эти конструкции только при проверке результата:{' '}
            {result.warnings.join(', ')}.
          </Notice>
        )}
        {result && !result.rows.length && (
          <Notice>Для выражения не удалось построить строки.</Notice>
        )}
        {!!result?.rows.length && (
          <div className={styles.tableWrap}>
            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Строка</th>
                  <th>Проверка RegExp</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map(({ value, valid }, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td>
                      <code>{value || '∅'}</code>
                    </td>
                    <td>
                      <span className={valid ? styles.count : styles.errorText}>
                        {valid ? 'Совпадает' : 'Не совпадает'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
