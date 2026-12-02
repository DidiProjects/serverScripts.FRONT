import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import dayjs from 'dayjs'
import { Route, Routes } from 'react-router'
import { starts } from '@/services/newSession'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { ME } from '@/test/me'
import NewSessionPage from './NewSessionPage'

// Local times, as the calendar shows them: free on the 3rd from 09:00 to 10:00.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute)
const WINDOWS = [{ start: at(3, 9).toISOString(), end: at(3, 10).toISOString() }]

beforeEach(() => {
  // Only the clock: the calendar opens on December 2026; timers stay real for userEvent.
  vi.useFakeTimers({ toFake: ['Date'], now: at(1, 12) })
})
afterEach(() => vi.useRealTimers())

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
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path="/sessoes/nova?ide=rstudio&quando=marcado">
      <Routes>
        <Route path="/sessoes/nova" element={<NewSessionPage />} />
        <Route path="/sessoes" element={<p>lista de sessões</p>} />
      </Routes>
    </WithShell>,
  )
}

async function pickDay(day: string) {
  await userEvent.click(await screen.findByRole('gridcell', { name: day }))
}

test('free periods become 30-minute starts; a window end is not a start', () => {
  expect(starts({ asap: { expected_start: null, reason: 'busy' }, windows: WINDOWS, slot_minutes: 30 })).toEqual([
    at(3, 9).toISOString(),
    at(3, 9, 30).toISOString(),
  ])
})

test('a booked time: a free day on the calendar, the hour typed, sent with its offset', async () => {
  const { handle } = api()
  handle.on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'b1' } }))
  mount()
  expect(await screen.findByRole('gridcell', { name: '2' })).toBeDisabled()
  await pickDay('3')
  const periods = screen.getByRole('group', { name: 'Períodos livres' })
  expect(within(periods).getByText('09:00 – 10:00')).toBeInTheDocument()
  const button = screen.getByRole('button', { name: 'Marcar sessão' })
  expect(button).toBeDisabled()

  const time = screen.getByRole('textbox', { name: 'Começa às' })
  await userEvent.type(time, '11:00')
  expect(screen.getByText(/Esse horário não está livre para esse tamanho/)).toBeInTheDocument()
  expect(button).toBeDisabled()
  await userEvent.clear(time)
  await userEvent.click(within(periods).getByText('09:00 – 10:00'))
  expect(time).toHaveValue('09:00')
  await userEvent.clear(time)
  await userEvent.type(time, '09:30')
  expect(screen.getByLabelText('Resumo')).toHaveTextContent('03/12 às 09:30, garantido')
  await userEvent.click(button)
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(handle.calls.find((c) => c.method === 'POST')?.body).toMatchObject({
    mode: 'scheduled',
    duration: 'PT4H',
    start: dayjs(at(3, 9, 30)).format(),
  })
})

test('slot_taken reloads the free periods and asks for another', async () => {
  const { handle, state } = api()
  handle.on('POST', '/v1/sessions', () => {
    state.windows = [{ start: at(4, 14).toISOString(), end: at(4, 15).toISOString() }]
    return problem('slot_taken', 409)
  })
  mount()
  await pickDay('3')
  await userEvent.type(screen.getByRole('textbox', { name: 'Começa às' }), '09:00')
  await userEvent.click(screen.getByRole('button', { name: 'Marcar sessão' }))
  expect(await screen.findByText('Esse horário acabou de ser ocupado. Escolha outro.')).toBeInTheDocument()
  await vi.waitFor(() => expect(screen.getByRole('gridcell', { name: '3' })).toBeDisabled())
  expect(screen.getByRole('gridcell', { name: '4' })).not.toBeDisabled()
  expect(screen.getByRole('button', { name: 'Marcar sessão' })).toBeDisabled()
})

test('no free day for that size says what to try', async () => {
  api([])
  mount()
  expect(await screen.findByText(/Nenhum horário livre nos próximos 14 dias/)).toBeInTheDocument()
})
