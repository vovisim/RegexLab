import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useSearchParams } from 'react-router-dom'
import { isPattern, isText, isTheme, read, validFlags, write } from './storage'
import { WorkspaceContext } from './workspace'
import type { TesterOptions } from './workspace'
import { Tester } from './pages/Tester'
import { Visualizer } from './pages/Visualizer'
import { Generator } from './pages/Generator'
import { Library } from './pages/Library'
import { Guide } from './pages/Guide'
import { Notice, PageTitle } from './ui'
import styles from './ui.module.css'

const defaultPattern = { pattern: '(?<ключ>[A-Z]+)-(\\d+)', flags: 'g' }
const defaultText = 'Задачи: LAB-104, DEV-28.\nГотово: LAB-207.\nНа проверке: DESIGN-52.'
const nav = [
  ['/', 'Тестер'],
  ['/visualize', 'Визуализатор'],
  ['/library', 'Библиотека'],
  ['/generate', 'Генератор'],
  ['/cheatsheet', 'Справочник'],
]

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className={styles.main}>
        <Notice error>Произошла ошибка интерфейса.</Notice>
        <button onClick={() => this.setState({ failed: false })}>Вернуться к работе</button>
      </main>
    ) : (
      this.props.children
    )
  }
}

function Shell() {
  const [query, setQuery] = useSearchParams()
  const [theme, setTheme] = useState(() => read('theme', isTheme, 'light'))
  const saved = read('active', isPattern, defaultPattern)
  const pattern = query.get('pattern') ?? saved.pattern
  const flags = validFlags(query.get('flags') ?? saved.flags)
  const text = query.get('text') ?? read('text', isText, defaultText)
  const replacement = query.get('replacement') ?? read('replacement', isText, '$<ключ>')
  const replace = (query.get('replace') ?? read('replace', isText, '0')) === '1'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    write('theme', theme)
  }, [theme])
  useEffect(() => {
    write('active', { pattern, flags })
    write('text', text)
    write('replacement', replacement)
    write('replace', replace ? '1' : '0')
  }, [pattern, flags, text, replacement, replace])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!pattern) return
      const history = read(
        'history',
        (value): value is (typeof defaultPattern)[] =>
          Array.isArray(value) && value.every(isPattern),
        [],
      )
      write(
        'history',
        [
          { pattern, flags },
          ...history.filter((item) => item.pattern !== pattern || item.flags !== flags),
        ].slice(0, 40),
      )
    }, 350)
    return () => window.clearTimeout(timer)
  }, [pattern, flags])

  function update(values: Record<string, string>) {
    setQuery(new URLSearchParams({ ...Object.fromEntries(query), pattern, flags, ...values }), {
      replace: true,
    })
  }

  function updateTester(values: Partial<TesterOptions>) {
    const next = { text, replacement, replace, ...values }
    update({ text: next.text, replacement: next.replacement, replace: next.replace ? '1' : '0' })
  }

  function link(path: string, value = pattern, options = flags, sample?: string) {
    const params = new URLSearchParams({ pattern: value, flags: options })
    if (path === '/') {
      params.set('text', sample ?? text)
      params.set('replacement', replacement)
      params.set('replace', sample === undefined && replace ? '1' : '0')
    }
    return `${path}?${params}`
  }

  return (
    <WorkspaceContext.Provider
      value={{
        pattern,
        flags,
        text,
        replacement,
        replace,
        link,
        setPattern: (value) => update({ pattern: value }),
        setFlags: (value) => update({ flags: value }),
        updateTester,
      }}
    >
      <a className={styles.skipLink} href="#main">
        К содержимому
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} to={link('/')}>
            <span aria-hidden="true">.*</span>RegexLab
          </Link>
          <nav className={styles.nav} aria-label="Разделы">
            {nav.map(([path, label]) => (
              <NavLink key={path} to={link(path)} end>
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            className={styles.theme}
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label="Тёмная тема"
            aria-pressed={theme === 'dark'}
          >
            <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
            <span>{theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}</span>
          </button>
        </div>
      </header>
      <main id="main" className={styles.main} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Tester />} />
          <Route path="/visualize" element={<Visualizer />} />
          <Route path="/library" element={<Library />} />
          <Route path="/generate" element={<Generator />} />
          <Route path="/cheatsheet" element={<Guide />} />
          <Route
            path="*"
            element={
              <>
                <PageTitle
                  tag="404"
                  title="Страница не найдена"
                  description="Проверьте адрес или вернитесь к тестеру."
                />
                <Link className={styles.button} to={link('/')}>
                  Открыть тестер
                </Link>
              </>
            }
          />
        </Routes>
      </main>
      <footer className={styles.footer}>
        <span>RegexLab</span>
        <span>Регулярные выражения ECMAScript</span>
      </footer>
    </WorkspaceContext.Provider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Boundary>
        <Shell />
      </Boundary>
    </BrowserRouter>
  )
}
