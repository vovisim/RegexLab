import { useEffect, useMemo, useRef, useState } from 'react'
import { parsePattern, ParseError } from '../regex/parser'
import type { Ast } from '../regex/parser'
import { nodeLabel, railroad } from '../regex/railroad'
import { download } from '../download'
import { Notice, PageTitle, Panel, PatternEditor } from '../ui'
import { useWorkspace } from '../workspace'
import styles from '../ui.module.css'

function findNode(node: Ast, index: number): Ast | undefined {
  if (index < node.start || index >= node.end) return undefined
  for (const child of node.children) {
    const found = findNode(child, index)
    if (found) return found
  }
  return node
}

function Tree({
  node,
  selected,
  select,
  open = false,
}: {
  node: Ast
  selected?: Ast
  select: (node: Ast) => void
  open?: boolean
}) {
  const action = (
    <button type="button" aria-pressed={selected === node} onClick={() => select(node)}>
      {nodeLabel(node)} {node.raw && <code>{node.raw}</code>}
    </button>
  )
  return (
    <li>
      {node.children.length ? (
        <details open={open}>
          <summary>
            {nodeLabel(node)}{' '}
            <span className={styles.muted}>
              [{node.start}, {node.end})
            </span>
          </summary>
          {action}
          <ul>
            {node.children.map((child, index) => (
              <Tree key={index} node={child} selected={selected} select={select} />
            ))}
          </ul>
        </details>
      ) : (
        action
      )}
    </li>
  )
}

export function Visualizer() {
  const { pattern, flags } = useWorkspace()
  const [input, setInput] = useState({ pattern, flags })
  useEffect(() => {
    const timer = window.setTimeout(() => setInput({ pattern, flags }), 250)
    return () => window.clearTimeout(timer)
  }, [pattern, flags])
  const [zoom, setZoom] = useState(100)
  const [selection, setSelection] = useState<{ root: Ast; node: Ast }>()
  const diagramRef = useRef<SVGSVGElement>(null)
  const parsed = useMemo(() => {
    try {
      const { pattern, flags } = input
      if (pattern.length > 5000)
        return { error: 'Диаграмма поддерживает паттерны длиной до 5000 символов.' }
      const root = parsePattern(pattern, flags)
      return { root, diagram: railroad(root) }
    } catch (error) {
      const message =
        error instanceof ParseError
          ? `Позиция ${error.position + 1}. ${error.message}`
          : 'Не удалось построить диаграмму.'
      return { error: message }
    }
  }, [input])
  const pending = input.pattern !== pattern || input.flags !== flags
  const { root, diagram, error } = pending ? {} : parsed
  const selected = selection && selection.root === root ? selection.node : undefined
  function select(node?: Ast) {
    setSelection(root && node ? { root, node } : undefined)
  }
  const viewWidth = (diagram?.width ?? 0) + 60
  const viewHeight = (diagram?.height ?? 0) + 32

  function exportSvg() {
    if (!diagramRef.current) return
    const svg = diagramRef.current.cloneNode(true) as SVGSVGElement
    svg.setAttribute('width', String(viewWidth))
    svg.setAttribute('height', String(viewHeight))
    svg.querySelectorAll('[tabindex]').forEach((item) => {
      item.removeAttribute('tabindex')
      item.removeAttribute('role')
      item.removeAttribute('aria-pressed')
    })
    download(
      'regex-railroad.svg',
      new XMLSerializer().serializeToString(svg),
      'image/svg+xml;charset=utf-8',
    )
  }

  return (
    <>
      <PageTitle
        tag="Структура выражения"
        title="Визуализатор"
        description="Проследите порядок элементов, альтернативы и повторения на диаграмме."
      />
      <PatternEditor
        invalid={!!error}
        range={selected ? [selected.start, selected.end] : undefined}
        onSelect={(index) =>
          select(root ? findNode(root, Math.min(index, pattern.length - 1)) : undefined)
        }
      />
      {pending && <Notice>Строится диаграмма…</Notice>}
      {error && <Notice error>{error}</Notice>}
      {!pattern && <Notice>Введите выражение, чтобы построить диаграмму.</Notice>}
      {diagram && root && pattern && (
        <>
          <Panel
            title="Синтаксическая диаграмма"
            action={
              <div className={styles.actions}>
                <button
                  aria-label="Уменьшить масштаб"
                  disabled={zoom <= 50}
                  onClick={() => setZoom(zoom - 25)}
                >
                  −
                </button>
                <output aria-label="Масштаб">{zoom}%</output>
                <button
                  aria-label="Увеличить масштаб"
                  disabled={zoom >= 200}
                  onClick={() => setZoom(zoom + 25)}
                >
                  +
                </button>
                <button onClick={exportSvg}>Скачать SVG</button>
              </div>
            }
          >
            <div
              className={styles.diagram}
              tabIndex={0}
              role="region"
              aria-label="Прокручиваемая диаграмма"
            >
              <svg
                ref={diagramRef}
                xmlns="http://www.w3.org/2000/svg"
                width={(viewWidth * zoom) / 100}
                height={(viewHeight * zoom) / 100}
                viewBox={`0 0 ${viewWidth} ${viewHeight}`}
                aria-label="Диаграмма railroad"
              >
                <g transform="translate(30 16)">
                  <g stroke="#648178" strokeWidth="2" fill="none" aria-hidden="true">
                    <path d={`M-20 ${diagram.axis} h20 M${diagram.width} ${diagram.axis} h20`} />
                    {diagram.wires.map((wire, index) => (
                      <path key={index} d={`M${wire.x} ${wire.y} ${wire.d}`} />
                    ))}
                    <circle cx="-20" cy={diagram.axis} r="4" fill="#648178" />
                    <circle cx={diagram.width + 20} cy={diagram.axis} r="4" />
                  </g>
                  {diagram.boxes.map(({ node, label, x, y, width, height }, index) => (
                    <g
                      key={index}
                      role="button"
                      tabIndex={0}
                      aria-pressed={selected === node}
                      aria-label={`${nodeLabel(node)} ${label}`}
                      onClick={() => select(node)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          select(node)
                        }
                      }}
                    >
                      <title>{node.raw || 'Пустая последовательность'}</title>
                      <rect
                        x={x}
                        y={y}
                        width={width}
                        height={height}
                        rx="6"
                        fill={selected === node ? '#a5f2d4' : '#eef8f3'}
                        stroke="#39775f"
                      />
                      <text
                        x={x + width / 2}
                        y={y + 21}
                        textAnchor="middle"
                        fill="#153d30"
                        fontFamily="monospace"
                        fontSize="13"
                      >
                        {label}
                      </text>
                    </g>
                  ))}
                </g>
              </svg>
            </div>
          </Panel>
          <Panel title="Дерево разбора">
            <ul className={styles.tree}>
              <Tree node={root} selected={selected} select={select} open />
            </ul>
          </Panel>
        </>
      )}
    </>
  )
}
