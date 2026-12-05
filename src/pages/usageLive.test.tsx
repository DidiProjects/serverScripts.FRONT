import { act, render, screen } from '@testing-library/react'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import type { LiveEvent } from '@/services/events'
import ProjectsPage from './admin/ProjectsPage'
import { ProjectFiles } from './files/ProjectFiles'

// The screens subscribe through useEvents; here the test is the stream.
const handlers = new Map<string, (event: LiveEvent) => void>()
vi.mock('@/hooks/useEvents', () => ({
  useEvents: (types: readonly string[], handler: (event: LiveEvent) => void) => {
    for (const type of types) handlers.set(type, handler)
  },
  useEventsHealthy: () => true,
}))

const GIB = 1024 ** 3
const AT = '2026-11-20T10:00:00Z'

function usage(project: string, used: number) {
  act(() => handlers.get('project.usage_changed')?.({ id: '1', type: 'project.usage_changed', data: { project, used, quota: 20 * GIB } }))
}

test('the Files bar follows what XFS counts, without a reload, and ignores other projects', async () => {
  const calls = fakeApi()
    .on('GET', '/v1/projects/painel', () => ({
      body: {
        slug: 'painel',
        name: 'Painel',
        kind: 'individual',
        members: [{ username: 'ana', display_name: 'Ana' }],
        disk: { used: GIB, quota: 20 * GIB },
        last_used_at: AT,
        expires_at: '2027-01-01T00:00:00Z',
        class: 'normal',
        lock: null,
      },
    }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', () => ({ body: { path: '', items: [] } })).calls
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <ProjectFiles
        projects={[{ slug: 'painel', name: 'Painel', kind: 'individual', members: 1 }]}
        slug="painel"
        path=""
        onPath={vi.fn()}
        onProject={vi.fn()}
        onClosed={vi.fn()}
      />
    </WithShell>,
  )
  const bar = await screen.findByLabelText('Espaço do projeto')
  expect(bar).toHaveTextContent('1,0 GB de 20,0 GB usados')
  const asked = calls.length

  usage('painel', 2 * GIB)
  expect(bar).toHaveTextContent('2,0 GB de 20,0 GB usados')
  usage('outro', 5 * GIB)
  expect(bar).toHaveTextContent('2,0 GB de 20,0 GB usados')
  expect(calls.length).toBe(asked)
})

test("the admin's projects follow the same event", async () => {
  fakeApi().on('GET', '/v1/admin/projects', () => ({
    body: [
      {
        slug: 'painel',
        name: 'Painel',
        kind: 'individual',
        members: 1,
        people: [{ username: 'ana', display_name: 'Ana' }],
        used_bytes: GIB,
        quota_bytes: 20 * GIB,
        project_class: 'normal',
        class_until: null,
        internet_access: false,
        last_used_at: AT,
        expires_at: '2027-01-01T00:00:00Z',
        storage_ready: true,
      },
    ],
  }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <ProjectsPage />
    </WithShell>,
  )
  expect(await screen.findByRole('button', { name: '1,0 GB de 20,0 GB' })).toBeInTheDocument()

  usage('painel', 3 * GIB)
  expect(screen.getByRole('button', { name: '3,0 GB de 20,0 GB' })).toBeInTheDocument()
})
