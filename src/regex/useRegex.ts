import { useEffect, useState } from 'react'
import type { RegexJob } from './regex.worker'

type Result<T> = { result?: T; error?: string; pending?: boolean }

export function useRegex<T>(job: RegexJob | null, delay = 250, attempt = 0): Result<T> {
  const key = job ? JSON.stringify({ job, attempt }) : ''
  const [response, setResponse] = useState<{ key: string; data: Result<T> }>()
  useEffect(() => {
    if (!key) return
    let worker: Worker | undefined
    let deadline: number | undefined
    let done = false
    function finish(data: Result<T>) {
      if (done) return
      done = true
      window.clearTimeout(deadline)
      worker?.terminate()
      setResponse({ key, data })
    }
    const debounce = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<Result<T>>) => finish(data)
        worker.onerror = () => finish({ error: 'Не удалось обработать выражение.' })
        deadline = window.setTimeout(
          () =>
            finish({
              error: 'Превышено время выполнения (2000 мс). Упростите паттерн или сократите текст.',
            }),
          2000,
        )
        worker.postMessage(JSON.parse(key).job)
      } catch {
        finish({ error: 'Не удалось запустить обработку выражения.' })
      }
    }, delay)
    return () => {
      done = true
      window.clearTimeout(debounce)
      window.clearTimeout(deadline)
      worker?.terminate()
    }
  }, [key, delay])
  if (!key) return {}
  return response?.key === key ? response.data : { pending: true }
}
