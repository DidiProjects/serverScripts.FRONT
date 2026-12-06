import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import ReservationsPage from './ReservationsPage'
import ServicesPage from './ServicesPage'
import { expectNoSpinners } from '@/test/spinners'

const CLIENT = {
  id: 'c1',
  authentik_client_id: 'linkedinho',
  authentik_application: 'linkedinho',
  name: 'linkedinho',
  slurm_account: 'svc-linkedinho',
  client_class: 'normal',
  weekly_hours: 10,
  max_reservation_cpus: 8,
  llm_minutes_per_batch: null,
  callback_url: null,
  state: 'active',
}

function mount(page: React.ReactNode) {
  render(<WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>{page}</WithShell>)
}

test('services: register shows the secret once; change class, address and suspend', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/clients', () => ({ body: [CLIENT] }))
    .on('POST', '/v1/admin/clients', () => ({ status: 201, body: { ...CLIENT, id: 'c2', name: 'trem', callback_secret: 's3cr3t' } }))
    .on('PUT', '/v1/admin/clients/c1', () => ({ body: CLIENT }))
  mount(<ServicesPage />)
  const card = await screen.findByLabelText('Serviço linkedinho')
  await userEvent.click(within(card).getByRole('button', { name: 'Suspender' }))
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ state: 'suspended' }))
  await userEvent.type(within(card).getByLabelText('Endereço dos webhooks (https)'), 'https://svc.example.org/h')
  await userEvent.click(within(card).getByRole('button', { name: 'Salvar endereço' }))
  await vi.waitFor(() =>
    expect(calls.filter((c) => c.method === 'PUT').at(-1)?.body).toEqual({ callback_url: 'https://svc.example.org/h' }),
  )

  const form = screen.getByLabelText('Cadastrar serviço')
  expectNoSpinners()
  await userEvent.type(within(form).getByLabelText('Client ID no authentik'), 'trem')
  await userEvent.type(within(form).getByLabelText('Aplicação no authentik (slug)'), 'serverscripts-trem')
  await userEvent.type(within(form).getByLabelText('Nome'), 'trem')
  await userEvent.type(within(form).getByLabelText('Conta no Slurm'), 'svc-trem')
  await userEvent.click(within(form).getByRole('button', { name: 'Cadastrar' }))
  expect(await screen.findByText('s3cr3t')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    authentik_client_id: 'trem',
    authentik_application: 'serverscripts-trem',
    name: 'trem',
    slurm_account: 'svc-trem',
    weekly_hours: null,
    max_reservation_cpus: null,
  })
})

test('reservations by day, without whose, and the AI window', async () => {
  fakeApi()
    .on('GET', '/v1/admin/queue', () => ({
      body: { sessions: [], reservations: [{ start: '2026-12-02T11:00:00Z', end: '2026-12-02T13:00:00Z', cpus: 8 }] },
    }))
    .on('GET', '/v1/admin/settings', () => ({ body: { settings: { 'llm.window': { start: '01:00', hours: 6, cpus: 8 } } } }))
  mount(<ReservationsPage />)
  expect(await screen.findByText(/às .* · 8 núcleos/)).toBeInTheDocument()
  expect(await screen.findByText('Janela da IA: todo dia às 01:00 (UTC), 6 h, 8 núcleos.')).toBeInTheDocument()
})
