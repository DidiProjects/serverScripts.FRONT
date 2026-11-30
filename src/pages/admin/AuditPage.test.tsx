import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { auditDetail } from '@/services/admin'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import AuditPage from './AuditPage'

const UPLOAD = {
  id: 2,
  at: '2026-12-01T12:00:00Z',
  actor_kind: 'person',
  actor: 'ana',
  action: 'file.uploaded',
  project: 'painel',
  target_kind: 'file',
  target_ref: '9f2c1aa3b4',
  size_bytes: 128 * 1024 * 1024,
  details: null,
}
const SETTINGS = { ...UPLOAD, id: 1, actor_kind: 'admin', actor: 'root', action: 'settings.changed', project: null, target_kind: null, target_ref: null, size_bytes: null, details: { 'idle.end_minutes': 45 } }

test('a file is shown as count, size and hash, never a name', () => {
  expect(auditDetail(UPLOAD)).toBe('1 arquivo · 128 MB · sha256 9f2c…')
  expect(auditDetail(SETTINGS)).toBe('idle.end_minutes: 45')
})

test('the audit filters by action and project; the Saída tab shows blocks', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/audit', () => ({ body: [UPLOAD, SETTINGS] }))
    .on('GET', '/v1/admin/egress/events', (call) => ({
      body: [
        {
          id: 9,
          at: '2026-12-01T12:00:00Z',
          session_id: 's1',
          project: 'painel',
          person: 'ana',
          source: 'git',
          destination: 'github.com/dono/repo',
          method: 'push',
          bytes_out: 2048,
          bytes_in: 0,
          changes: 3,
          commits: 1,
          decision: call.path.includes('decision=blocked') ? 'blocked' : 'allowed',
          block_reason: 'data file',
        },
      ],
    }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <AuditPage />
    </WithShell>,
  )
  const table = await screen.findByRole('table', { name: 'Registros' })
  expect(table).toHaveTextContent('1 arquivo · 128 MB · sha256 9f2c…')
  await userEvent.type(screen.getByLabelText('Ação'), 'file.uploaded')
  await userEvent.type(screen.getByLabelText('Projeto'), 'painel')
  await userEvent.click(screen.getByRole('button', { name: 'Filtrar' }))
  await vi.waitFor(() => expect(calls.at(-1)?.path).toBe('/v1/admin/audit?action=file.uploaded&project=painel&limit=100'))

  await userEvent.click(screen.getByRole('tab', { name: 'Saída' }))
  const out = await screen.findByRole('table', { name: 'Saídas' })
  expect(out).toHaveTextContent('github.com/dono/repo · 1 commits · 3 arquivos')
  await userEvent.click(screen.getByLabelText('Só bloqueios'))
  expect(await within(out).findByText('bloqueado (data file)')).toBeInTheDocument()
})
