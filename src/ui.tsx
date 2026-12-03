import { useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { flagOptions, validFlags } from './storage'
import { useWorkspace } from './workspace'
import styles from './ui.module.css'

export function PageTitle({
  tag,
  title,
  description,
}: {
  tag: string
  title: string
  description: string
}) {
  return (
    <div className={styles.pageTitle}>
      <div className={styles.eyebrow}>
        <span />
        {tag}
      </div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  )
}

export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={styles.panel + ' ' + className}>
      <div className={styles.panelHead}>
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function tokenKind(token: string) {
  if (token.startsWith('\\')) return styles.escape
  if (token.startsWith('[')) return styles.characterClass
  if (/^[*+?{]/.test(token)) return styles.quantifier
  if (/^[()|^$.]/.test(token)) return styles.operator
  return undefined
}

function highlight(pattern: string, range?: [number, number]) {
  const tokens =
    pattern.match(
      /\\(?:[kpP]<[^>]*>|[upP]\{[^}]*\}|u[\da-fA-F]{4}|x[\da-fA-F]{2}|.)|\[(?:\\.|[^\]\\])*\]|\(\?(?:<[^>]+>|<=|<!|[:=!])|\{\d+(?:,\d*)?\}\??|[+*?]\??|[()|^$.]|./gu,
    ) ?? []
  let offset = 0
  return tokens.map((token) => {
    const start = offset
    offset += token.length
    const a = range ? Math.max(start, range[0]) : offset
    const b = range ? Math.min(offset, range[1]) : offset
    return (
      <span key={start} className={tokenKind(token)}>
        {a < b ? (
          <>
            {token.slice(0, a - start)}
            <mark>{token.slice(a - start, b - start)}</mark>
            {token.slice(b - start)}
          </>
        ) : (
          token
        )}
      </span>
    )
  })
}

export function PatternEditor({
  range,
  onSelect,
  invalid,
}: {
  range?: [number, number]
  onSelect?: (index: number) => void
  invalid?: boolean
}) {
  const { pattern, flags, setPattern, setFlags } = useWorkspace()
  const overlay = useRef<HTMLDivElement>(null)
  const id = useId()
  const moveOverlay = (input: HTMLInputElement) => {
    if (overlay.current) overlay.current.scrollLeft = input.scrollLeft
  }
  return (
    <Panel title="Регулярное выражение" action={<span className={styles.engine}>ECMAScript</span>}>
      <div className={styles.panelBody}>
        <div className={styles.patternShell}>
          <span aria-hidden="true">/</span>
          <div className={styles.patternInput}>
            <div className={styles.patternOverlay} aria-hidden="true" ref={overlay}>
              {highlight(pattern, range)}
            </div>
            <input
              id={id}
              aria-label="Регулярное выражение"
              aria-invalid={invalid}
              value={pattern}
              placeholder="Введите паттерн"
              autoComplete="off"
              spellCheck={false}
              onScroll={(event) => moveOverlay(event.currentTarget)}
              onSelect={(event) => {
                moveOverlay(event.currentTarget)
                onSelect?.(event.currentTarget.selectionStart ?? 0)
              }}
              onChange={(event) => setPattern(event.target.value)}
            />
          </div>
          <span aria-hidden="true">
            /<b>{flags}</b>
          </span>
        </div>
        <div className={styles.flagRow} role="group" aria-label="Флаги">
          <span>Флаги</span>
          {flagOptions.map(([flag, label]) => (
            <button
              key={flag}
              type="button"
              className={styles.flag}
              aria-label={`${flag} — ${label}`}
              aria-pressed={flags.includes(flag)}
              title={label}
              onClick={() =>
                setFlags(flags.includes(flag) ? flags.replace(flag, '') : validFlags(flags + flag))
              }
            >
              {flag}
            </button>
          ))}
        </div>
      </div>
    </Panel>
  )
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <p className={styles.notice} data-error={error} role={error ? 'alert' : 'status'}>
      {children}
    </p>
  )
}
