import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { starts } from '@/services/newSession'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import NewSessionPage from './NewSessionPage'

const ME = {
  username: 'ana',
  display_name: 'Ana',
  is_admin: false,
  projects: [{ slug: 'painel', name: 'Painel', kind: 'team', members: 2 }],
  limits: { cpus: [1, 8], memory_mb_per_cpu: 2457, hours: [1, 12], concurrent_sessions: 2, weekly_scheduled_hours: 40 },
}
const WINDOWS = [{ start: '2026-12-02T11:00:00Z', end: '2026-12-02T12:00:00Z' }]

function api(windows = WINDOWS) {
  const state = { windows }
  const handle = fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/projects/painel/packages', () => ({ body: { r: [], python: [], node: [] } }))
    .on('GET', '/v1/sessions/availability', () => ({
      body: { asap: { expected_start: null, reason: 'busy' }, windows: state.windows, slot_minutes: 30 },
    }))
  return { handle, state }
}

function mount() {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path="/sessoes/nova?quando=marcado">
      <Routes>
        <Route path="/sessoes/nova" element={<NewSessionPage />} />
        <Route path="/sessoes" element={<p>lista de sessões</p>} />
      </Routes>
    </WithShell>,
  )
}

test('free periods become 30-minute starts; a window end is not a start', () => {
  expect(starts({ asap: { expected_start: null, reason: 'busy' }, windows: WINDOWS, slot_minutes: 30 })).toEqual([
    '2026-12-02T11:00:00.000Z',
    '2026-12-02T11:30:00.000Z',
  ])
})

test('a booked time: pick a free start, see it guaranteed, and book it', async () => {
  const { handle } = api()
  handle.on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'b1' } }))
  mount()
  const periods = await screen.findByRole('group', { name: 'Períodos livres' })
  const button = screen.getByRole('button', { name: 'Agendar sessão' })
  expect(button).toBeDisabled()
  await userEvent.click(within(periods).getAllByRole('button')[1])
  expect(screen.getByLabelText('Resumo')).toHaveTextContent(/Garantido: .* das .* às /)
  await userEvent.click(button)
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(handle.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
    mode: 'scheduled',
    start: '2026-12-02T11:30:00.000Z',
  })
})

test('slot_taken reloads the free periods and asks for another', async () => {
  const { handle, state } = api()
  handle.on('POST', '/v1/sessions', () => {
    state.windows = [{ start: '2026-12-02T14:00:00Z', end: '2026-12-02T14:30:00Z' }]
    return problem('slot_taken', 409)
  })
  mount()
  const periods = await screen.findByRole('group', { name: 'Períodos livres' })
  await userEvent.click(within(periods).getAllByRole('button')[0])
  await userEvent.click(screen.getByRole('button', { name: 'Agendar sessão' }))
  expect(await screen.findByText('Esse horário acabou de ser ocupado. Escolha outro.')).toBeInTheDocument()
  await vi.waitFor(() => expect(within(screen.getByRole('group', { name: 'Períodos livres' })).getAllByRole('button')).toHaveLength(1))
  expect(screen.getByRole('button', { name: 'Agendar sessão' })).toBeDisabled()
})

test('no free period for that size says what to try', async () => {
  api([])
  mount()
  expect(await screen.findByText(/Nenhum período livre nos próximos dias/)).toBeInTheDocument()
})
