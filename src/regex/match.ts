export interface Capture {
  name: string
  value?: string
  range?: [number, number]
}

export interface Match {
  value: string
  start: number
  end: number
  groups: Capture[]
}

export interface MatchResult {
  matches: Match[]
  replacement?: string
}

export function matchText(
  pattern: string,
  flags: string,
  text: string,
  replacement?: string,
): MatchResult {
  const expression = new RegExp(pattern, flags + 'd')
  const matches: Match[] = []
  const found = expression.global ? text.matchAll(expression) : [expression.exec(text)]
  for (const match of found) {
    if (!match) continue
    const groups: Capture[] = match.slice(1).map((value, i) => ({
      name: String(i + 1),
      value,
      range: match.indices?.[i + 1],
    }))
    for (const [name, value] of Object.entries(match.groups ?? {})) {
      groups.push({ name, value, range: match.indices?.groups?.[name] })
    }
    matches.push({
      value: match[0],
      start: match.index,
      end: match.index + match[0].length,
      groups,
    })
  }
  expression.lastIndex = 0
  return {
    matches,
    replacement: replacement === undefined ? undefined : text.replace(expression, replacement),
  }
}
