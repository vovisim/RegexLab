import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import catalog from '../catalog.json'
import { isSavedPattern, read, validFlags, write } from '../storage'
import type { SavedPattern } from '../storage'
import { download } from '../download'
import { Notice, PageTitle, Panel } from '../ui'
import { useWorkspace } from '../workspace'
import styles from '../ui.module.css'

const categories = [...new Set(catalog.map(({ category }) => category))]
const validCollection = (value: unknown): value is SavedPattern[] =>
  Array.isArray(value) && value.every(isSavedPattern)
const normalize = (text: string) => text.toLocaleLowerCase('ru').trim()
type Card = SavedPattern & { yes?: string[]; no?: string[]; category?: string }

export function Library() {
  const { pattern, flags, link } = useWorkspace()
  const [collection, setCollection] = useState(() => read('collection', validCollection, []))
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [draft, setDraft] = useState<SavedPattern>()
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>()
  const file = useRef<HTMLInputElement>(null)
  const editorId = useId()
  const rowMatches = (item: SavedPattern) =>
    normalize([item.title, item.description, ...item.tags].join(' ')).includes(normalize(query))
  const groups = categories
    .filter((item) => !category || item === category)
    .map((item) => ({
      title: item,
      cards: catalog.filter((card) => card.category === item && rowMatches(card)),
    }))
  const personal = !category || category === 'personal' ? collection.filter(rowMatches) : []
  const visible = groups.some((group) => group.cards.length) || personal.length

  useEffect(() => {
    write('collection', collection)
  }, [collection])

  async function importCollection(selected: File) {
    try {
      const data = JSON.parse(await selected.text())
      if (data?.version !== 1 || !validCollection(data.value)) throw new Error()
      const incoming = data.value.map((item: SavedPattern) => ({
        ...item,
        id: crypto.randomUUID(),
      }))
      setCollection((current) => [...current, ...incoming])
      setFeedback({ text: `Импортировано: ${incoming.length}.` })
    } catch {
      setFeedback({ text: 'Не удалось прочитать коллекцию RegexLab версии 1.', error: true })
    }
  }

  function renderCard(item: Card) {
    return (
      <article className={styles.card} key={item.id}>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <code className={styles.patternCode}>
          {item.pattern ? `/${item.pattern}/${item.flags}` : `/(?:)/${item.flags}`}
        </code>
        {!!item.tags.length && (
          <div className={styles.tags}>
            {item.tags.map((tag, index) => (
              <span key={index}>{tag}</span>
            ))}
          </div>
        )}
        {item.yes && (
          <dl className={styles.examples}>
            <dt>Подходит</dt>
            <dd>
              {item.yes.map((value) => (
                <code key={value}>{value}</code>
              ))}
            </dd>
            <dt>Не подходит</dt>
            <dd>
              {item.no?.map((value) => (
                <code key={value}>{value}</code>
              ))}
            </dd>
          </dl>
        )}
        <div className={styles.actions}>
          <Link
            className={styles.button}
            to={link(
              '/',
              item.pattern,
              item.flags,
              item.yes && [...item.yes, ...item.no!].join('\n'),
            )}
          >
            Тестер
          </Link>
          <Link className={styles.button} to={link('/visualize', item.pattern, item.flags)}>
            Диаграмма
          </Link>
          {!item.category && (
            <>
              <button onClick={() => setDraft(item)}>Изменить</button>
              <button
                onClick={() => {
                  if (window.confirm(`Удалить паттерн «${item.title}»?`)) {
                    setCollection(collection.filter(({ id }) => id !== item.id))
                    if (draft?.id === item.id) setDraft(undefined)
                  }
                }}
              >
                Удалить
              </button>
            </>
          )}
        </div>
      </article>
    )
  }

  return (
    <>
      <PageTitle
        tag="Коллекция"
        title="Библиотека паттернов"
        description="Открывайте готовые выражения и сохраняйте свои шаблоны."
      />
      <Panel title="Поиск и управление">
        <div className={styles.settings}>
          <label className={styles.field}>
            Поиск
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Название, описание или тег"
            />
          </label>
          <label className={styles.field}>
            Категория
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">Все категории</option>
              <option value="personal">Мои паттерны</option>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <button
            className={styles.primary}
            onClick={() =>
              setDraft({
                id: crypto.randomUUID(),
                title: '',
                description: '',
                tags: [],
                pattern,
                flags,
              })
            }
          >
            Добавить паттерн
          </button>
        </div>
        <div className={styles.settings}>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const selected = event.target.files?.[0]
              if (selected) void importCollection(selected)
              event.target.value = ''
            }}
          />
          <button onClick={() => file.current?.click()}>Импорт JSON</button>
          <button
            onClick={() =>
              download(
                'regexlab-collection.json',
                JSON.stringify({ version: 1, value: collection }, null, 2),
                'application/json',
              )
            }
          >
            Экспорт JSON
          </button>
        </div>
      </Panel>
      {feedback && <Notice error={feedback.error}>{feedback.text}</Notice>}
      {draft && (
        <Panel title={draft.title ? 'Редактор паттерна' : 'Новый паттерн'}>
          <form
            className={styles.editorForm}
            key={draft.id}
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const title = String(data.get('title')).trim()
              if (!title) {
                setFeedback({ text: 'Введите название паттерна.', error: true })
                return
              }
              const item = {
                id: draft.id,
                title,
                description: String(data.get('description')).trim(),
                pattern: String(data.get('pattern')),
                flags: validFlags(String(data.get('flags'))),
                tags: String(data.get('tags'))
                  .split(',')
                  .map((tag) => tag.trim())
                  .filter(Boolean),
              }
              setCollection(
                collection.some(({ id }) => id === item.id)
                  ? collection.map((entry) => (entry.id === item.id ? item : entry))
                  : [...collection, item],
              )
              setDraft(undefined)
              setFeedback({ text: 'Паттерн сохранён.' })
            }}
          >
            <label className={styles.field} htmlFor={editorId}>
              Название
              <input id={editorId} name="title" defaultValue={draft.title} required autoFocus />
            </label>
            <label className={styles.field}>
              Паттерн
              <input name="pattern" defaultValue={draft.pattern} />
            </label>
            <label className={styles.field}>
              Флаги
              <input name="flags" defaultValue={draft.flags} pattern="[gimsuy]*" />
            </label>
            <label className={styles.field}>
              Описание
              <textarea name="description" rows={2} defaultValue={draft.description} />
            </label>
            <label className={styles.field}>
              Теги через запятую
              <input name="tags" defaultValue={draft.tags.join(', ')} />
            </label>
            <div className={styles.actions}>
              <button className={styles.primary}>Сохранить</button>
              <button type="button" onClick={() => setDraft(undefined)}>
                Отмена
              </button>
            </div>
          </form>
        </Panel>
      )}
      {(!category || category === 'personal') && (
        <section>
          <h2 className={styles.sectionTitle}>Мои паттерны</h2>
          {personal.length ? (
            <div className={styles.cards}>{personal.map(renderCard)}</div>
          ) : (
            <Notice>
              {query
                ? 'Среди сохранённых паттернов совпадений нет.'
                : 'Сохранённых паттернов пока нет.'}
            </Notice>
          )}
        </section>
      )}
      {groups
        .filter((group) => group.cards.length)
        .map((group) => (
          <section key={group.title}>
            <h2 className={styles.sectionTitle}>{group.title}</h2>
            <div className={styles.cards}>{group.cards.map(renderCard)}</div>
          </section>
        ))}
      {!visible && category !== 'personal' && (
        <Notice>По заданным условиям паттерны не найдены.</Notice>
      )}
    </>
  )
}
