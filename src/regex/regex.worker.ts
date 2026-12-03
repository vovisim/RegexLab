import { generateStrings } from './generator'
import { matchText } from './match'
import { ParseError } from './parser'

export type RegexJob =
  | { kind: 'match'; pattern: string; flags: string; text: string; replacement?: string }
  | { kind: 'generate'; pattern: string; flags: string; count: number; limit: number }

self.onmessage = ({ data }: MessageEvent<RegexJob>) => {
  try {
    const result =
      data.kind === 'match'
        ? matchText(data.pattern, data.flags, data.text, data.replacement)
        : generateStrings(data.pattern, data.flags, data.count, data.limit)
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({
      error:
        error instanceof ParseError
          ? `Позиция ${error.position + 1}. ${error.message}`
          : error instanceof SyntaxError
            ? `Ошибка компиляции. ${error.message}`
            : error instanceof Error
              ? error.message
              : 'Ошибка обработки выражения.',
    })
  }
}
