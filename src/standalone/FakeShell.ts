import type { ShellContext } from '@/remote/shell'

/** The shell's side in isolated mode and in tests: a fixed person, no token unless given. */
export function fakeShell(changes: Partial<ShellContext> = {}): ShellContext {
  return {
    contract: 1,
    getAccessToken: async () => null,
    user: {
      username: 'ana',
      displayName: 'Ana',
      groups: ['exec-proj-painel'],
      mfa: false,
    },
    basePath: '',
    navigate: () => {},
    notify: () => {},
    apiBaseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:8000',
    ...changes,
  }
}
