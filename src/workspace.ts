import { createContext, useContext } from 'react'
import type { PatternState } from './storage'

export type TesterOptions = { text: string; replacement: string; replace: boolean }
export interface Workspace extends PatternState, TesterOptions {
  setPattern: (value: string) => void
  setFlags: (value: string) => void
  updateTester: (value: Partial<TesterOptions>) => void
  link: (path: string, pattern?: string, flags?: string, text?: string) => string
}

export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  return useContext(WorkspaceContext)!
}
