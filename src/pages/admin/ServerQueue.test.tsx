import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { AdminGate } from './AdminGate'
import QueuePage from './QueuePage'
import ServerPage from './ServerPage'
import { expectNoSpinners } from '@/test/spinners'

const ADMIN = fakeShell({
  apiBaseUrl: 'http://api.test',
  user: { username: 'root', displayName: 'Admin', groups: ['serverscripts:admin'], mfa: true },
})

function mount(page: React.ReactNode, shell = ADMIN) {
  render(
    <WithShell shell={shell}>
      <AdminGate>{page}</AdminGate>
    </WithShell>,
  )
}

test('without a second factor the admin screens refuse, as the API does', () => {
  mount(<ServerPage />, fakeShell({ user: { ...ADMIN.user, mfa: false } }))
  expect(screen.getByText('Só o admin, entrando com o segundo fator, usa estas telas.')).toBeInTheDocument()
})

test('the server: occupancy by class, sessions by state, reservations, and pausing', async () => {
  const state = { paused: false }
  const api = fakeApi()
    .on('GET', '/v1/admin/server', () => ({
      body: {
        paused: state.paused,
        cpus_total: 16,
        cpus_used: 6,
        by_class: [
          { job_class: 'alta', cpus: 4, jobs: 1 },
          { job_class: 'normal', cpus: 2, jobs: 1 },
        ],
        reservations_today: [{ start: '2026-12-01T13:00:00Z', end: '2026-12-01T15:00:00Z', cpus: 8 }],
        sessions_by_state: { ready: 2, queued: 1 },
        services_by_state: { running: 1 },
      },
    }))
    .on('POST', '/v1/admin/server/pause', () => {
      state.paused = true
      return { status: 204 }
    })
  mount(<ServerPage />)
  expect(await screen.findByText('6 de 16 núcleos em uso · 10 livres')).toBeInTheDocument()
  expect(screen.getByText('Classe alta: 4 núcleos em 1 job')).toBeInTheDocument()
  expect(screen.getByLabelText('Sessões')).toHaveTextContent('2 abertas · 1 na fila')
  expect(screen.getByLabelText('Sessões de serviço')).toHaveTextContent('1 rodando')
  expect(screen.getByLabelText('Reservas de hoje')).toHaveTextContent('8 núcleos')
  await userEvent.click(screen.getByRole('button', { name: 'Pausar novas sessões' }))
  expect(await screen.findByText(/Novas sessões estão pausadas/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Liberar novas sessões' })).toBeInTheDocument()
  expect(api.calls.some((c) => c.path === '/v1/admin/server/pause')).toBe(true)
})

test('the queue: filter by class, change class, one more hour, end with confirmation', async () => {
  const api = fakeApi()
    .on('GET', '/v1/admin/queue', () => ({
      body: {
        sessions: [
          { session_id: 's1', person: 'ana', project: 'painel', job_class: 'normal', ide: 'rstudio', cpus: 2, memory_mb: 4914, state: 'ready', mode: 'asap', expected_start: null, ends_at: null, slurm_job_id: 101 },
          { session_id: 's2', person: 'bia', project: 'tese', job_class: 'alta', ide: 'jupyter', cpus: 4, memory_mb: 9828, state: 'queued', mode: 'asap', expected_start: null, ends_at: null, slurm_job_id: 102 },
        ],
        services: [
          { id: 'v1', client: 'trem.API', service: 'trem-ia', state: 'running', gpus: 0, cpus: 18, minutes: 60, expected_start: null, started_at: '2026-12-08T10:00:00Z', ends_at: '2026-12-08T11:00:00Z', slurm_job_id: 103 },
        ],
        reservations: [],
      },
    }))
    .on('POST', '/v1/admin/service-sessions/v1/end', () => ({ status: 204 }))
    .on('POST', '/v1/admin/jobs/101/class', () => ({ status: 204 }))
    .on('POST', '/v1/admin/sessions/s1/extend', () => ({ body: {} }))
    .on('POST', '/v1/admin/sessions/s2/end', () => ({ body: {} }))
  mount(<QueuePage />)
  const table = await screen.findByRole('table', { name: 'Fila' })
  expect(within(table).getAllByRole('row')).toHaveLength(3)
  expectNoSpinners()

  await userEvent.click(screen.getByRole('combobox', { name: 'Classe' }))
  await userEvent.click(await screen.findByRole('option', { name: 'alta' }))
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  await userEvent.click(screen.getByRole('combobox', { name: 'Classe' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Todas' }))

  await userEvent.click(screen.getByRole('combobox', { name: 'Classe de ana em painel' }))
  await userEvent.click(await screen.findByRole('option', { name: 'fundo' }))
  await vi.waitFor(() => expect(api.calls.find((c) => c.path === '/v1/admin/jobs/101/class')?.body).toEqual({ job_class: 'fundo' }))

  await userEvent.click(within(table).getByRole('button', { name: '+1 h' }))
  await vi.waitFor(() => expect(api.calls.some((c) => c.path === '/v1/admin/sessions/s1/extend')).toBe(true))

  const bia = within(table).getByText('bia').closest('tr') as HTMLElement
  await userEvent.click(within(bia).getByRole('button', { name: 'Encerrar' }))
  expect(bia).toHaveTextContent('Encerrar?')
  await userEvent.click(within(bia).getByRole('button', { name: 'Encerrar' }))
  await vi.waitFor(() => expect(api.calls.some((c) => c.path === '/v1/admin/sessions/s2/end')).toBe(true))

  const services = screen.getByRole('table', { name: 'Sessões de serviço' })
  const service = within(services).getByText('trem-ia').closest('tr') as HTMLElement
  expect(service).toHaveTextContent('trem.API')
  expect(service).toHaveTextContent('rodando até')
  expect(service).toHaveTextContent('18 núcleos · 60 min')
  await userEvent.click(within(service).getByRole('button', { name: 'Encerrar' }))
  await userEvent.click(within(service).getByRole('button', { name: 'Encerrar' }))
  await vi.waitFor(() => expect(api.calls.some((c) => c.path === '/v1/admin/service-sessions/v1/end')).toBe(true))
})
