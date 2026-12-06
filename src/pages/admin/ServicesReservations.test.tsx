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
    .on('GET', '/v1/admin/clients/c1/service-images', () => ({ body: [] }))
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

const OPTION = {
  id: 'o1',
  name: 'trem-ia',
  image_ref: `ghcr.io/didiprojects/trem-ia@sha256:${'a'.repeat(64)}`,
  digest: `sha256:${'a'.repeat(64)}`,
  models: ['model.gguf'],
  health_route: '/health',
  preference: 9,
  gpus: 0,
  cpus: 18,
  max_minutes: 60,
  idle_minutes: 15,
  state: 'active',
  created_at: '2026-12-06T20:00:00Z',
}

test('services: an option is registered with its resources and retired', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/clients', () => ({ body: [CLIENT] }))
    .on('GET', '/v1/admin/clients/c1/service-images', () => ({ body: [OPTION] }))
    .on('POST', '/v1/admin/clients/c1/service-images', () => ({ status: 201, body: OPTION }))
    .on('DELETE', '/v1/admin/service-images/o1', () => ({ status: 204 }))
  mount(<ServicesPage />)
  const options = await screen.findByLabelText('Opções do serviço')
  expect(await within(options).findByText('model.gguf')).toBeInTheDocument()

  await userEvent.click(within(options).getByRole('button', { name: 'Aposentar' }))
  await vi.waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))

  const add = within(options).getByRole('button', { name: 'Cadastrar opção' })
  expect(add).toBeDisabled()
  const fill = async (label: string, value: string) => {
    const field = within(options).getByLabelText(label)
    await userEvent.clear(field)
    await userEvent.click(field)
    await userEvent.paste(value)
  }
  await fill('Serviço', 'trem-ia')
  await fill('Preferência (1–9)', '9')
  await fill('Imagem (ghcr…@sha256:…)', OPTION.image_ref)
  await fill('Modelos (separados por vírgula)', 'a.gguf, b.gguf')
  await fill('Núcleos', '18')
  await fill('Minutos por sessão', '60')
  await fill('Minutos ocioso', '15')
  await userEvent.click(add)
  await vi.waitFor(() =>
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'trem-ia',
      preference: 9,
      image_ref: OPTION.image_ref,
      models: ['a.gguf', 'b.gguf'],
      health_route: '/health',
      gpus: 0,
      cpus: 18,
      max_minutes: 60,
      idle_minutes: 15,
    }),
  )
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
