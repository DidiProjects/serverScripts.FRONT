import dayjs from 'dayjs'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { fakeShell } from '@/standalone/FakeShell'
import { ME } from '@/test/me'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import NewSessionPage from './NewSessionPage'
import { expectNoSpinners } from '@/test/spinners'


function api() {
  return fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/projects/painel/packages', () => ({ body: { r: ['dplyr', 'sf'], python: ['pandas'], node: [] } }))
    .on('GET', '/v1/sessions/availability', () => ({
      body: { asap: { expected_start: '2026-12-01T17:00:00Z', reason: 'reservation' }, windows: [], slot_minutes: 30 },
    }))
}

function mount(path = '/sessoes/nova?projeto=painel&ide=rstudio') {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path={path}>
      <Routes>
        <Route path="/sessoes/nova" element={<NewSessionPage />} />
        <Route path="/sessoes" element={<p>lista de sessões</p>} />
      </Routes>
    </WithShell>,
  )
}

test('the IDE comes from the card, cores carry their memory and the summary has the estimate', async () => {
  const calls = api().calls
  mount()
  expect(await screen.findByRole('heading', { name: 'Nova sessão de RStudio' })).toBeInTheDocument()
  const cores = screen.getByRole('combobox', { name: 'Núcleos' })
  expect(cores).toHaveValue('2 núcleos')
  expectNoSpinners()
  expect(screen.getByText('4,8 GB de memória: ela vem com os núcleos.')).toBeInTheDocument()
  await userEvent.click(cores)
  const four = await screen.findByRole('option', { name: /4 núcleos/ })
  expect(four).toHaveTextContent('9,6 GB')
  await userEvent.click(four)
  expect(screen.getByLabelText('Resumo')).toHaveTextContent('4 núcleos · 9,6 GB')
  expect(await within(screen.getByLabelText('Resumo')).findByText(/previsão por volta de/)).toBeInTheDocument()
  expect(calls.some((c) => c.path.includes('/v1/sessions/availability') && c.path.includes('duration=PT4H'))).toBe(true)
})

test('with the queue silent the memory is left out, never shown as zero', async () => {
  fakeApi()
    .on('GET', '/v1/me', () => ({ body: { ...ME, limits: { ...ME.limits, memory_mb_per_cpu: null } } }))
    .on('GET', '/v1/projects/painel/packages', () => ({ body: { r: [], python: [], node: [] } }))
    .on('GET', '/v1/sessions/availability', () => ({ body: { asap: null, windows: [], slot_minutes: 30 } }))
  mount()
  expect(await screen.findByText('A memória vem com os núcleos.')).toBeInTheDocument()
  expect(screen.getByLabelText('Resumo')).toHaveTextContent('2 núcleos')
  expect(screen.getByLabelText('Resumo')).not.toHaveTextContent('GB')
})

test('the duration is typed as hh:mm, in quarters of an hour, and goes as ISO 8601', async () => {
  const calls = api().on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount()
  const duration = await screen.findByRole('textbox', { name: 'Duração' })
  expect(duration).toHaveValue('04:00')
  await userEvent.clear(duration)
  await userEvent.type(duration, '03:20')
  expect(screen.getByText('Em passos de 15 minutos (00, 15, 30 ou 45).')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Pedir sessão' })).toBeDisabled()
  await userEvent.clear(duration)
  await userEvent.type(duration, '00:30')
  expect(screen.getByText('Entre 01:00 e 12:00.')).toBeInTheDocument()
  await userEvent.clear(duration)
  await userEvent.type(duration, '03:30')
  expect(screen.getByLabelText('Resumo')).toHaveTextContent('3 h 30 min')
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    project: 'painel',
    ide: 'rstudio',
    cpus: 2,
    duration: 'PT3H30M',
    mode: 'asap',
  })
})

test('while the request is on its way the button says so and spins', async () => {
  let answer: (a: { status: number; body: unknown }) => void = () => {}
  api().on('POST', '/v1/sessions', () => new Promise((resolve) => (answer = resolve)))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Pedir sessão' }))
  const sending = await screen.findByRole('button', { name: /Pedindo sessão…/ })
  expect(sending).toBeDisabled()
  expect(within(sending).getByRole('progressbar')).toBeInTheDocument()
  answer({ status: 201, body: { id: 'new' } })
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
})

test('packages follow the IDE and can be edited and restored; the request carries only what changed', async () => {
  const calls = api().on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount()
  await userEvent.click(await screen.findByRole('button', { name: /Pacotes instalados antes de abrir/ }))
  const r = await screen.findByRole('group', { name: 'Pacotes R' })
  // MUI's chip deletes with its CancelIcon.
  await userEvent.click(within(within(r).getByRole('button', { name: 'sf' })).getByTestId('CancelIcon'))
  expect(within(r).queryByText('sf')).toBeNull()
  await userEvent.click(within(r).getByRole('button', { name: 'Restaurar padrão' }))
  expect(within(r).getByText('sf')).toBeInTheDocument()
  await userEvent.type(within(r).getByLabelText('Adicionar pacote R'), 'terra{Enter}')

  await userEvent.click(screen.getByRole('combobox', { name: 'IDE' }))
  await userEvent.click(await screen.findByRole('option', { name: 'JupyterLab' }))
  expect(await screen.findByRole('group', { name: 'Pacotes Python' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('combobox', { name: 'IDE' }))
  await userEvent.click(await screen.findByRole('option', { name: 'RStudio' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    project: 'painel',
    ide: 'rstudio',
    cpus: 2,
    duration: 'PT4H',
    mode: 'asap',
    packages: { r: ['dplyr', 'sf', 'terra'] },
  })
})

test('a terminal session prepares R and Python packages and is asked as "terminal"', async () => {
  const calls = api().on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount('/sessoes/nova?projeto=painel&ide=terminal')
  expect(await screen.findByRole('heading', { name: 'Nova sessão de Terminal' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Pacotes instalados antes de abrir/ }))
  expect(await screen.findByRole('group', { name: 'Pacotes R' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Pacotes Python' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ ide: 'terminal' })
})

test('too many sessions is said with the limit', async () => {
  api().on('POST', '/v1/sessions', () => problem('too_many_sessions', 422, { limit: 2 }))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('Você já tem 2 sessões. Encerre uma para pedir outra.')).toBeInTheDocument()
})

// The other session ends at 17:10 tomorrow (local time): the first bookable slot is 17:30.
const LOCK_ENDS = dayjs().add(1, 'day').hour(17).minute(10).second(0).millisecond(0)

test('a project in use: no "Pedir sessão", and Marcar books from when it frees up', async () => {
  fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/projects/painel/packages', () => ({ body: { r: [], python: [], node: [] } }))
    .on('GET', '/v1/sessions/availability', () => ({
      body: {
        asap: { expected_start: LOCK_ENDS.toISOString(), reason: 'locked' },
        windows: [{ start: LOCK_ENDS.toISOString(), end: LOCK_ENDS.add(1, 'day').toISOString() }],
        slot_minutes: 30,
      },
    }))
  mount()
  const alert = await screen.findByText(/O projeto está em uso até/)
  expect(screen.getByRole('button', { name: 'Pedir sessão' })).toBeDisabled()
  await userEvent.click(within(alert.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Marcar' }))
  expect(await screen.findByRole('button', { name: 'Marcar sessão' })).toBeInTheDocument()
  expect(screen.getByRole('textbox', { name: 'Começa às' })).toHaveValue('17:30')
})

test('internet: a switch, off by default, only where the admin allows the project', async () => {
  const calls = api()
    .on('GET', '/v1/projects/painel', () => ({ body: { slug: 'painel', name: 'Painel', internet: true, lock: null } }))
    .on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount()
  const toggle = await screen.findByRole('switch', { name: 'Acesso à internet nesta sessão' })
  expect(toggle).not.toBeChecked()
  const summary = screen.getByLabelText('Resumo')
  expect(within(summary).getByText(/Sem internet/)).toBeInTheDocument()
  await userEvent.click(toggle)
  expect(within(summary).getByText(/Com internet: a sessão pode enviar dados do projeto para fora/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ internet: true }))
})

test('a project without internet: no switch, and the request never asks for it', async () => {
  const calls = api()
    .on('GET', '/v1/projects/painel', () => ({ body: { slug: 'painel', name: 'Painel', internet: false, lock: null } }))
    .on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount()
  expect(await within(await screen.findByLabelText('Resumo')).findByText(/Sem internet/)).toBeInTheDocument()
  expect(screen.queryByRole('switch', { name: /internet/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).not.toHaveProperty('internet'))
})
