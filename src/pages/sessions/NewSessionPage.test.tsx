import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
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

function api() {
  return fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/projects/painel/packages', () => ({ body: { r: ['dplyr', 'sf'], python: ['pandas'], node: [] } }))
    .on('GET', '/v1/sessions/availability', () => ({
      body: { asap: { expected_start: '2026-12-01T17:00:00Z', reason: 'reservation' }, windows: [], slot_minutes: 30 },
    }))
}

function mount() {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path="/sessoes/nova?projeto=painel">
      <Routes>
        <Route path="/sessoes/nova" element={<NewSessionPage />} />
        <Route path="/sessoes" element={<p>lista de sessões</p>} />
      </Routes>
    </WithShell>,
  )
}

test('cores carry their memory, no memory field, and the summary has the estimate and its reason', async () => {
  api()
  mount()
  const cores = await screen.findByRole('group', { name: 'Núcleos' })
  expect(within(cores).getByRole('button', { name: /4 · 9,6 GB/ })).toBeInTheDocument()
  expect(within(cores).queryByRole('button', { name: /^9 ·/ })).toBeNull()
  expect(screen.queryByLabelText(/memória/i)).toBeNull()
  expect(screen.getByText('Precisa de mais memória? Escolha mais núcleos.')).toBeInTheDocument()
  const summary = screen.getByLabelText('Resumo')
  expect(await within(summary).findByText(/Previsão: começa por volta de .* \(o servidor está reservado até lá\)/)).toBeInTheDocument()
})

test('packages follow the IDE and can be edited and restored; the request carries only what changed', async () => {
  const calls = api().on('POST', '/v1/sessions', () => ({ status: 201, body: { id: 'new' } })).calls
  mount()
  const r = await screen.findByRole('group', { name: 'Pacotes R' })
  // MUI's chip deletes with its CancelIcon.
  await userEvent.click(within(within(r).getByRole('button', { name: 'sf' })).getByTestId('CancelIcon'))
  expect(within(r).queryByText('sf')).toBeNull()
  await userEvent.click(within(r).getByRole('button', { name: 'Restaurar padrão' }))
  expect(within(r).getByText('sf')).toBeInTheDocument()
  await userEvent.type(within(r).getByLabelText('Adicionar pacote R'), 'terra{Enter}')

  await userEvent.click(screen.getByRole('radio', { name: /JupyterLab/ }))
  expect(await screen.findByRole('group', { name: 'Pacotes Python' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('radio', { name: /RStudio/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('lista de sessões')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    project: 'painel',
    ide: 'rstudio',
    cpus: 2,
    hours: 4,
    mode: 'asap',
    packages: { r: ['dplyr', 'sf', 'terra'] },
  })
})

test('too many sessions is said with the limit', async () => {
  api().on('POST', '/v1/sessions', () => problem('too_many_sessions', 422, { limit: 2 }))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Pedir sessão' }))
  expect(await screen.findByText('Você já tem 2 sessões. Encerre uma para pedir outra.')).toBeInTheDocument()
})
