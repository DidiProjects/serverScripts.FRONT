import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import ProjectsPage from './ProjectsPage'
import { expectNoSpinners } from '@/test/spinners'

const GIB = 1024 ** 3
const PROJECT = {
  slug: 'painel',
  name: 'Painel',
  kind: 'team',
  members: 2,
  people: [
    { username: 'ana', display_name: 'Ana' },
    { username: 'bia', display_name: null },
  ],
  used_bytes: GIB,
  quota_bytes: 20 * GIB,
  project_class: 'normal',
  class_until: null,
  internet_access: false,
  last_used_at: '2026-11-24T13:00:00Z',
  expires_at: new Date(Date.now() + 10 * 24 * 3600e3).toISOString(),
  storage_ready: true,
}

function api() {
  return fakeApi()
    .on('GET', '/v1/admin/projects', () => ({ body: [PROJECT] }))
    .on('PUT', '/v1/admin/projects/painel', (call) => ({ body: { ...PROJECT, ...(call.body as object) } }))
}

function mount() {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <ProjectsPage />
    </WithShell>,
  )
}

function put(calls: { method: string; body: unknown }[]) {
  return calls.filter((c) => c.method === 'PUT').map((c) => c.body)
}

test('quota in GB and 30 more days', async () => {
  const { calls } = api()
  mount()
  const table = await screen.findByRole('table', { name: 'Projetos' })
  expect(table).toHaveTextContent('10 dias')
  await userEvent.click(within(table).getByRole('button', { name: '1,0 GB de 20,0 GB' }))
  const quota = within(table).getByLabelText('Cota (GB)')
  expectNoSpinners()
  await userEvent.clear(quota)
  await userEvent.type(quota, '5a0')
  expect(quota).toHaveValue('50')
  await userEvent.click(within(table).getByRole('button', { name: 'Salvar' }))
  await vi.waitFor(() => expect(put(calls)).toEqual([{ quota_bytes: 50 * GIB }]))
  await userEvent.click(within(table).getByRole('button', { name: 'Estender 30 dias' }))
  await vi.waitFor(() => expect(put(calls)).toHaveLength(2))
  const extended = put(calls)[1] as { expires_at: string }
  expect(Date.parse(extended.expires_at) - Date.parse(PROJECT.expires_at)).toBe(30 * 24 * 3600e3)
})

test('internet asks first, saying what it opens', async () => {
  const { calls } = api()
  mount()
  await userEvent.click(await screen.findByLabelText('Internet de painel'))
  expect(screen.getByText(/qualquer membro de painel pode enviar dados do projeto para fora/)).toBeInTheDocument()
  expect(put(calls)).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Ligar' }))
  await vi.waitFor(() => expect(put(calls)).toEqual([{ internet_access: true }]))
})

test('the high class needs a return date', async () => {
  const { calls } = api()
  mount()
  const table = await screen.findByRole('table', { name: 'Projetos' })
  await userEvent.click(within(table).getByRole('button', { name: 'Classe alta' }))
  const save = within(table).getByRole('button', { name: 'Salvar' })
  expect(save).toBeDisabled()
  await userEvent.type(within(table).getByLabelText('Até'), '2026-12-20')
  await userEvent.click(save)
  await vi.waitFor(() => expect(put(calls)[0]).toMatchObject({ project_class: 'alta' }))
})

test('closing needs the identifier typed', async () => {
  const { calls } = api().on('DELETE', '/v1/admin/projects/painel', () => ({ status: 202, body: { slug: 'painel', state: 'closed' } }))
  mount()
  const table = await screen.findByRole('table', { name: 'Projetos' })
  await userEvent.click(within(table).getByRole('button', { name: 'Encerrar' }))
  const confirm = within(table).getByRole('button', { name: 'Encerrar e apagar tudo' })
  expect(confirm).toBeDisabled()
  await userEvent.type(within(table).getByLabelText('Digite painel para confirmar'), 'painel')
  await userEvent.click(confirm)
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({ confirm: 'painel' }))
})

test('who is in each project; removing someone asks first and says why it was refused', async () => {
  let inSession = true
  const calls = api().on('DELETE', '/v1/admin/projects/painel/members/bia', () =>
    inSession ? { status: 409, body: { code: 'project_in_use', status: 409 } } : { status: 204 },
  ).calls
  mount()
  const row = (await screen.findByText('Painel')).closest('tr') as HTMLElement
  expect(row).toHaveTextContent('Ana')
  expect(row).toHaveTextContent('bia')
  await userEvent.click(within(row).getByRole('button', { name: 'Remover bia de painel' }))
  expect(screen.getByText('Remover bia de painel? A pessoa deixa de ver os arquivos e de abrir sessões no projeto.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remover' }))
  expect(await screen.findByText(/Essa pessoa tem sessão aberta/)).toBeInTheDocument()
  inSession = false
  await userEvent.click(screen.getByRole('button', { name: 'Remover' }))
  await vi.waitFor(() => expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2))
})
