import type { ReactNode } from 'react'
import { MemoryRouter, parsePath } from 'react-router'
import { type ShellContext, ShellReact } from '@/remote/shell'
import { fakeShell } from '@/standalone/FakeShell'

/** Renders `children` as the remote would be inside the shell, at `path`. */
export function WithShell({
  shell = fakeShell(),
  path = '/',
  state,
  children,
}: {
  shell?: ShellContext
  path?: string
  /** The router location's state, as a navigate(…, { state }) leaves it. */
  state?: unknown
  children: ReactNode
}) {
  return (
    <ShellReact.Provider value={shell}>
      <MemoryRouter initialEntries={[state === undefined ? path : { ...parsePath(path), state }]}>{children}</MemoryRouter>
    </ShellReact.Provider>
  )
}
