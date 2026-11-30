import { createContext, useContext } from 'react'

/** What the shell (trem.FRONT) gives the remote: docs/SHELL.md, section 1. */
export interface ShellContext {
  contract: 1
  getAccessToken(): Promise<string | null>
  user: {
    username: string
    displayName: string
    email?: string
    groups: readonly string[]
    mfa: boolean
  }
  basePath: string
  navigate(to: string): void
  notify(message: string, variant?: 'success' | 'info' | 'warning' | 'error'): void
  apiBaseUrl: string
}

export const SUPPORTED_CONTRACT = 1

export const ShellReact = createContext<ShellContext | null>(null)

export function useShell(): ShellContext {
  const shell = useContext(ShellReact)
  if (!shell) throw new Error('useShell outside the remote App')
  return shell
}
