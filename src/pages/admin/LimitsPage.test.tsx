import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import LimitsPage from './LimitsPage'
import { expectNoSpinners } from '@/test/spinners'

const SETTINGS = {
  'session.cpus': { min: 1, max: 8, default: 2 },
  'session.hours': { min: 1, max: 12, default: 4 },
  'session.extend_step_hours': 1,
  'session.max_concurrent_per_person': 2,
  'schedule.weekly_hours_per_person': 40,
  'schedule.lead_minutes': { min: 30, max: 20160 },
  'schedule.slot_minutes': 30,
  'schedule.asap_slack': { cpus: 2 },
  'schedule.reserve_slack': { cpus: 4 },
  'idle.warn_minutes': 20,
  'idle.end_minutes': 30,
  'idle.cpu_threshold': 0.05,
  'prep.limits': { cpus: 2, minutes: 30 },
  'estimate.notify_earlier_minutes': 30,
  'project.default_quota_bytes': 21474836480,
  'retention.days': 30,
  'retention.warn_days': 7,
  'egress.alert_bytes_per_day': 52428800,
  'llm.window': null,
}
const CLASSES = [
  { job_class: 'alta', priority: 1000, max_cpus: null },
  { job_class: 'normal', priority: 100, max_cpus: null },
  { job_class: 'fundo', priority: 0, max_cpus: 8 },
]

function api() {
  return fakeApi()
    .on('GET', '/v1/admin/settings', () => ({ body: { settings: SETTINGS } }))
    .on('GET', '/v1/admin/classes', () => ({ body: CLASSES }))
}

function mount() {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <LimitsPage />
    </WithShell>,
  )
}

test('only what changed is sent, and the AI window can be switched on', async () => {
  const calls = api()
    .on('PUT', '/v1/admin/settings', (call) => ({ body: { settings: { ...SETTINGS, ...(call.body as object) } } }))
    .calls
  mount()
  const form = await screen.findByLabelText('Limites')
  const inactivity = within(form).getAllByLabelText('Fim')[0]
  await userEvent.clear(inactivity)
  await userEvent.type(inactivity, '45')
  await userEvent.click(within(form).getByLabelText('Janela da IA todos os dias'))
  expectNoSpinners()
  await userEvent.click(within(form).getByRole('button', { name: 'Salvar limites' }))
  expect(await within(form).findByText('Limites salvos.')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
    'idle.end_minutes': 45,
    'llm.window': { start: '01:00', hours: 6, cpus: 8 },
  })
})

test('a refused value is marked on its field in words', async () => {
  api().on('PUT', '/v1/admin/settings', () =>
    problem('invalid_request', 422, { fields: { 'idle.warn_minutes': 'must come before idle.end_minutes' } }),
  )
  mount()
  const form = await screen.findByLabelText('Limites')
  const warn = within(form).getByLabelText('Aviso')
  await userEvent.clear(warn)
  await userEvent.type(warn, '40')
  await userEvent.click(within(form).getByRole('button', { name: 'Salvar limites' }))
  expect(await within(form).findByText('O aviso precisa vir antes do fim.')).toBeInTheDocument()
  expect(within(form).getByText(/veja os campos em vermelho/)).toBeInTheDocument()
})

test('the cores limit shows the node, and a max above it is refused in words', async () => {
  fakeApi()
    .on('GET', '/v1/admin/settings', () => ({
      body: { settings: SETTINGS, node: { cpus: 22, memory_mb: 103334, memory_mb_per_cpu: 4697 } },
    }))
    .on('GET', '/v1/admin/classes', () => ({ body: CLASSES }))
    .on('PUT', '/v1/admin/settings', () =>
      problem('invalid_request', 422, { fields: { 'session.cpus': "max above the node's 22 cores" } }),
    )
  mount()
  const form = await screen.findByLabelText('Limites')
  expect(within(form).getByText('Nó: 22 núcleos · 100,9 GB')).toBeInTheDocument()
  const max = within(form).getAllByLabelText('Máximo')[0]
  await userEvent.clear(max)
  await userEvent.type(max, '23')
  await userEvent.click(within(form).getByRole('button', { name: 'Salvar limites' }))
  expect(await within(form).findByText('O máximo passou dos núcleos do nó.')).toBeInTheDocument()
})

test('class limits: empty is no limit', async () => {
  const calls = api().on('PUT', '/v1/admin/classes', () => ({ body: CLASSES })).calls
  mount()
  const card = await screen.findByLabelText('Classes')
  const fundo = within(card).getByLabelText('Classe fundo (prioridade 0)')
  await userEvent.clear(fundo)
  await userEvent.type(within(card).getByLabelText('Classe alta (prioridade 1000)'), '1x2')
  await userEvent.click(within(card).getByRole('button', { name: 'Salvar classes' }))
  expect(await within(card).findByText('Classes salvas.')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ limits: { alta: 12, normal: null, fundo: null } })
})
