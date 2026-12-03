export interface SavedPattern {
  id: string
  title: string
  description: string
  tags: string[]
  pattern: string
  flags: string
}

export const flagOptions = [
  ['g', 'Все вхождения'],
  ['i', 'Без учёта регистра'],
  ['m', 'Многострочный режим'],
  ['s', 'Точка включает перевод строки'],
  ['u', 'Режим Unicode'],
  ['y', 'Поиск с текущей позиции'],
] as const

export const validFlags = (flags: string) =>
  flagOptions
    .map(([flag]) => flag)
    .filter((flag) => flags.includes(flag))
    .join('')

export function isSavedPattern(value: unknown): value is SavedPattern {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<SavedPattern>
  return (
    typeof p.id === 'string' &&
    !!p.id &&
    typeof p.title === 'string' &&
    !!p.title.trim() &&
    typeof p.description === 'string' &&
    typeof p.pattern === 'string' &&
    typeof p.flags === 'string' &&
    p.flags === validFlags(p.flags) &&
    Array.isArray(p.tags) &&
    p.tags.every((tag) => typeof tag === 'string')
  )
}

export function read<T>(key: string, validate: (value: unknown) => value is T, fallback: T): T {
  try {
    const data = JSON.parse(localStorage.getItem('regexlab:' + key) ?? 'null')
    if (data?.version === 1 && validate(data.value)) return data.value
  } catch {
    /* Хранилище может быть недоступно. */
  }
  return fallback
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem('regexlab:' + key, JSON.stringify({ version: 1, value }))
  } catch {
    /* В текущей сессии интерфейс продолжает работать. */
  }
}

export const isText = (value: unknown): value is string => typeof value === 'string'
export const isTheme = (value: unknown): value is 'dark' | 'light' =>
  value === 'dark' || value === 'light'

export interface PatternState {
  pattern: string
  flags: string
}
export function isPattern(value: unknown): value is PatternState {
  return (
    !!value &&
    typeof value === 'object' &&
    'pattern' in value &&
    'flags' in value &&
    isText(value.pattern) &&
    isText(value.flags)
  )
}
