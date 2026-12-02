import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { type ShellContext, ShellReact } from '@/remote/shell'
import { fakeShell } from '@/standalone/FakeShell'

/** Renders `children` as the remote would be inside the shell, at `path`. */
export function WithShell({
  shell = fakeShell(),
  path = '/',
  children,
}: {
  shell?: ShellContext
  path?: string
  children: ReactNode
}) {
  return (
    <ShellReact.Provider value={shell}>
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    </ShellReact.Provider>
  )
}
