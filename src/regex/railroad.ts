import type { Ast } from './parser'

type Wire = { d: string; x: number; y: number }
export interface Diagram {
  width: number
  height: number
  axis: number
  wires: Wire[]
  boxes: { node: Ast; label: string; x: number; y: number; width: number; height: number }[]
}

export function nodeLabel(node: Ast): string {
  const labels = {
    sequence: 'Последовательность',
    choice: 'Альтернативы',
    literal: 'Литерал',
    class: 'Класс символов',
    dot: 'Любой символ',
    escape: 'Escape-последовательность',
    group: 'Группа',
    repeat: 'Повторение',
    anchor: 'Якорь',
    assertion: 'Проверка окружения',
    reference: 'Обратная ссылка',
    property: 'Свойство Unicode',
  }
  return labels[node.kind]
}

export function railroad(node: Ast): Diagram {
  const wires: Wire[] = []
  const boxes: Diagram['boxes'] = []
  const line = (x: number, y: number, d: string) => wires.push({ x, y, d })
  const put = (child: Diagram, x: number, y: number) => {
    wires.push(...child.wires.map((wire) => ({ ...wire, x: wire.x + x, y: wire.y + y })))
    boxes.push(...child.boxes.map((box) => ({ ...box, x: box.x + x, y: box.y + y })))
  }
  const result = (width: number, height: number, axis: number): Diagram => ({
    width,
    height,
    axis,
    boxes,
    wires,
  })
  const box = (label: string, x: number, y: number, width: number) =>
    boxes.push({ node, label, x, y, width, height: 32 })
  const children = node.children.map(railroad)
  if (node.kind === 'sequence' && children.length) {
    const axis = Math.max(...children.map((child) => child.axis))
    let x = 0
    children.forEach((child, index) => {
      if (index) {
        line(x, axis, 'h16')
        x += 16
      }
      put(child, x, axis - child.axis)
      x += child.width
    })
    return result(x, axis + Math.max(...children.map((child) => child.height - child.axis)), axis)
  }
  if (node.kind === 'choice') {
    const widest = Math.max(...children.map((child) => child.width))
    const axis = children[0].axis
    let y = 0
    for (const child of children) {
      const branch = y + child.axis
      line(0, axis, `h12 v${branch - axis} h12`)
      put(child, 24, y)
      line(24 + child.width, branch, `h${widest - child.width + 12} v${axis - branch} h12`)
      y += child.height + 16
    }
    return result(widest + 48, y - 16, axis)
  }
  if (node.kind === 'repeat') {
    const child = children[0]
    const q = node.quantifier!
    const labelWidth = Math.max(48, q.raw.length * 9 + 20)
    const bodyWidth = Math.max(child.width, labelWidth + 16)
    const width = bodyWidth + 48
    const top = q.min === 0 ? 20 : 0
    const axis = child.axis + top
    const loop = child.height + top + 26
    const labelX = (width - labelWidth) / 2
    put(child, 24, top)
    line(0, axis, 'h24')
    line(24 + child.width, axis, `h${width - 24 - child.width}`)
    if (q.min === 0) line(0, axis, `h12 v${8 - axis} h${width - 24} v${axis - 8} h12`)
    line(width - 12, axis, `v${loop - axis} h${labelX + labelWidth - width + 12}`)
    line(labelX, loop, `h${12 - labelX} v${axis - loop}`)
    line(labelX - 10, loop - 4, 'l-5 4 l5 4')
    box(q.raw, labelX, loop - 16, labelWidth)
    return result(width, loop + 16, axis)
  }
  if (node.kind === 'group' || node.kind === 'assertion') {
    const child = children[0]
    const label = node.name
      ? `Группа ${node.name}`
      : node.kind === 'assertion'
        ? node.groupType!
        : node.groupType === '?:'
          ? 'Группа (?:)'
          : 'Группа'
    const labelWidth = label.length * 9 + 22
    const width = Math.max(child.width + 24, labelWidth + 24)
    const offset = (width - child.width) / 2
    const axis = child.axis + 44
    put(child, offset, 44)
    line(0, axis, `h${offset}`)
    line(offset + child.width, axis, `h${offset}`)
    box(label, (width - labelWidth) / 2, 4, labelWidth)
    return result(width, child.height + 52, axis)
  }
  const raw = node.raw || 'ε'
  const label = raw.length > 38 ? raw.slice(0, 37) + '…' : raw
  const width = Math.max(38, label.length * 9 + 22)
  box(label, 0, 0, width)
  return result(width, 32, 16)
}
