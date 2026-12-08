import { fireEvent, render, screen, within } from '@testing-library/react'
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

test('services: register shows the secret once; change address and suspend', async () => {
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
  digest: 'a'.repeat(64),
  model: 'model.gguf',
  health_route: '/health',
  preference: 1,
  gpus: 0,
  cpus: 18,
  max_minutes: 60,
  idle_minutes: 15,
  created_at: '2026-12-06T20:00:00Z',
}
const GPU = { ...OPTION, id: 'o2', model: 'grande.gguf', gpus: 1, cpus: 4, preference: 2 }

async function fill(scope: HTMLElement, label: string, value: string) {
  const field = within(scope).getByLabelText(label)
  await userEvent.clear(field)
  if (value) {
    await userEvent.click(field)
    await userEvent.paste(value)
  }
}

test('services: options in their order, moved by drag or arrows, changed in place and retired', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/clients', () => ({ body: [CLIENT] }))
    .on('GET', '/v1/admin/clients/c1/service-images', () => ({ body: [OPTION, GPU] }))
    .on('PUT', '/v1/admin/clients/c1/services/trem-ia/order', () => ({ status: 204 }))
    .on('PATCH', '/v1/admin/service-images/o1', () => ({ body: OPTION }))
    .on('DELETE', '/v1/admin/service-images/o2', () => ({ status: 204 }))
  mount(<ServicesPage />)
  const order = await screen.findByRole('list', { name: 'Ordem de trem-ia' })
  const [first, second] = within(order).getAllByRole('listitem')
  expect(first).toHaveTextContent('1º')
  expect(first).toHaveTextContent('model.gguf · 18 núcleos')
  expect(second).toHaveTextContent('grande.gguf · 1 GPU · 4 núcleos')
  expect(within(order).queryByText(/Aposentada/)).not.toBeInTheDocument()

  fireEvent.dragStart(second)
  fireEvent.dragOver(first)
  fireEvent.drop(first)
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ ids: ['o2', 'o1'] }))

  await userEvent.click(within(order).getByRole('button', { name: 'Descer 1ª opção' }))
  await vi.waitFor(() => expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(2))
  expect(calls.filter((c) => c.method === 'PUT')[1].body).toEqual({ ids: ['o2', 'o1'] })
  expect(within(order).getByRole('button', { name: 'Subir 1ª opção' })).toBeDisabled()

  await userEvent.click(within(first).getByRole('button', { name: 'Editar' }))
  const edit = within(order).getByRole('listitem', { name: 'Editar 1ª opção' })
  await fill(edit, 'Núcleos', '6')
  await fill(edit, 'Modelo', '')
  await userEvent.click(within(edit).getByRole('button', { name: 'Salvar' }))
  await vi.waitFor(() =>
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ cpus: 6, model: null }),
  )

  const gpu = within(order).getAllByRole('listitem')[1]
  await userEvent.click(within(gpu).getByRole('button', { name: 'Aposentar' }))
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
  await userEvent.click(within(gpu).getByRole('button', { name: 'Confirmar' }))
  await vi.waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
})

test('services: a new option names its service and one model, and goes last', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/clients', () => ({ body: [CLIENT] }))
    .on('GET', '/v1/admin/clients/c1/service-images', () => ({ body: [OPTION] }))
    .on('POST', '/v1/admin/clients/c1/service-images', () => ({ status: 201, body: GPU }))
  mount(<ServicesPage />)
  const options = await screen.findByRole('group', { name: 'Opções do serviço' })
  await userEvent.click(await within(options).findByRole('button', { name: 'Nova opção' }))
  const form = within(options).getByRole('group', { name: 'Nova opção' })
  expect(within(form).getByLabelText('Serviço')).toHaveValue('trem-ia')
  const save = within(form).getByRole('button', { name: 'Salvar' })
  expect(save).toBeDisabled()
  await fill(form, 'Imagem (ghcr…@sha256:…)', OPTION.image_ref)
  await fill(form, 'Modelo', 'grande.gguf')
  await fill(form, 'GPUs', '1')
  await fill(form, 'Núcleos', '4')
  await fill(form, 'Minutos por sessão', '60')
  await fill(form, 'Minutos ocioso', '15')
  await userEvent.click(save)
  await vi.waitFor(() =>
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'trem-ia',
      image_ref: OPTION.image_ref,
      model: 'grande.gguf',
      gpus: 1,
      cpus: 4,
      max_minutes: 60,
      idle_minutes: 15,
      health_route: '/health',
    }),
  )
})

test('reservations by day, without whose, and the AI window', async () => {
  fakeApi()
    .on('GET', '/v1/admin/queue', () => ({
      body: { sessions: [], services: [], reservations: [{ start: '2026-12-02T11:00:00Z', end: '2026-12-02T13:00:00Z', cpus: 8 }] },
    }))
    .on('GET', '/v1/admin/settings', () => ({ body: { settings: { 'llm.window': { start: '01:00', hours: 6, cpus: 8 } } } }))
  mount(<ReservationsPage />)
  expect(await screen.findByText(/às .* · 8 núcleos/)).toBeInTheDocument()
  expect(await screen.findByText('Janela da IA: todo dia às 01:00 (UTC), 6 h, 8 núcleos.')).toBeInTheDocument()
})
