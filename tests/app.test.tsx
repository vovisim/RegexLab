// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../src/App'
import { matchText } from '../src/regex/match'

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.stubGlobal(
    'Worker',
    class {
      onmessage?: (event: { data: unknown }) => void
      postMessage({
        pattern,
        flags,
        text,
        replacement,
      }: {
        pattern: string
        flags: string
        text: string
        replacement?: string
      }) {
        this.onmessage?.({ data: { result: matchText(pattern, flags, text, replacement) } })
      }
      terminate() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('восстанавливает вход по URL, показывает группы и переносит паттерн между экранами', async () => {
  window.history.replaceState(
    {},
    '',
    '/?pattern=(%3F%3Cword%3Eab)&flags=g&text=ab+ab&replace=1&replacement=%24%3Cword%3E!',
  )
  render(<App />)
  expect(await screen.findByText('ab! ab!')).toBeTruthy()
  expect(within(screen.getByRole('table')).getAllByText('word')).toHaveLength(2)
  fireEvent.click(screen.getByRole('link', { name: 'Визуализатор' }))
  expect(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Регулярное выражение' }).value,
  ).toBe('(?<word>ab)')
  const diagram = within(screen.getByRole('region', { name: 'Прокручиваемая диаграмма' }))
  const literal = diagram.getByRole('button', { name: 'Литерал a' })
  fireEvent.click(literal)
  expect(literal.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('link', { name: 'Генератор' }))
  expect(
    screen.getByRole<HTMLInputElement>('textbox', { name: 'Регулярное выражение' }).value,
  ).toBe('(?<word>ab)')
})

it('сохраняет тему и коллекцию, подтверждает удаление', () => {
  window.history.replaceState({}, '', '/library')
  localStorage.setItem('regexlab:collection', 'broken')
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Тёмная тема' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  fireEvent.click(screen.getByRole('button', { name: 'Добавить паттерн' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Название' }), {
    target: { value: 'Мой шаблон' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  expect(screen.getByRole('heading', { name: 'Мой шаблон' })).toBeTruthy()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
  expect(screen.getByRole('heading', { name: 'Мой шаблон' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
  expect(screen.queryByRole('heading', { name: 'Мой шаблон' })).toBeNull()
  expect(confirm).toHaveBeenCalledTimes(2)
})

it('показывает страницу неизвестного маршрута', () => {
  window.history.replaceState({}, '', '/unknown')
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy()
})
