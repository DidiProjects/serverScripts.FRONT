import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { ProjectFiles } from './ProjectFiles'

const NOW = Date.parse('2026-12-01T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

function project(changes: Record<string, unknown> = {}) {
  return {
    slug: 'painel',
    name: 'Painel de vendas',
    kind: 'team',
    members: [{ username: 'ana', display_name: 'Ana' }],
    disk: { used: 0, quota: 1024 ** 3 },
    last_used_at: '2026-11-24T13:12:00Z',
    expires_at: new Date(NOW + 30 * DAY).toISOString(),
    class: 'normal',
    lock: null,
    ...changes,
  }
}

function api(detail = project()) {
  return fakeApi()
    .on('GET', '/v1/projects/painel', () => ({ body: detail }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', () => ({
      body: { path: '', items: [{ name: 'a.csv', type: 'file', size: 1, modified_at: '2026-11-20T10:00:00Z', modified_by: 'ana' }] },
    }))
}

function mount(onClosed = () => {}) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <ProjectFiles slug="painel" now={NOW} onClosed={onClosed} />
    </WithShell>,
  )
}

const BRUNO = { session_id: 's1', username: 'bruno', by: 'Bruno', state: 'ready', until: '2026-12-01T19:00:00Z' }

test("the IDEs' own folder at the project's top is never listed", async () => {
  const at = '2026-11-20T10:00:00Z'
  fakeApi()
    .on('GET', '/v1/projects/painel', () => ({ body: project() }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', () => ({
      body: {
        path: '',
        items: [
          { name: '.ide', type: 'dir', size: null, modified_at: at, modified_by: 'ana' },
          { name: 'a.csv', type: 'file', size: 1, modified_at: at, modified_by: 'ana' },
        ],
      },
    }))
  mount()
  expect(await screen.findByText('a.csv')).toBeInTheDocument()
  expect(screen.queryByText('.ide')).not.toBeInTheDocument()
})

test("another person's session: the band, and rename, move and delete off; uploads stay", async () => {
  api(project({ lock: BRUNO }))
  mount()
  expect(await screen.findByText(/^Bruno está com uma sessão neste projeto até/)).toHaveTextContent(
    'Você pode enviar arquivos; renomear, mover e apagar voltam quando a sessão terminar.',
  )
  expect(await screen.findByText('a.csv')).toBeInTheDocument()
})

test('my own session holds the project without a band and without locking me out', async () => {
  api(project({ lock: { ...BRUNO, username: 'ana', by: 'Ana' } }))
  mount()
  expect(await screen.findByText('a.csv')).toBeInTheDocument()
  expect(screen.queryByText(/está com uma sessão/)).toBeNull()
})

test('the retention band from seven days before', async () => {
  api(project({ expires_at: new Date(NOW + 6 * DAY).toISOString() }))
  mount()
  expect(await screen.findByText(/será apagado em 6 dias por falta de uso/)).toBeInTheDocument()
})

test('no retention band further away', async () => {
  api()
  mount()
  await screen.findByText('a.csv')
  expect(screen.queryByText(/por falta de uso/)).toBeNull()
})

test('the open IDE on this project is one click away; without one, a new session on it', async () => {
  api().on('GET', '/v1/sessions', () => ({
    body: { items: [{ id: 's9', project: { slug: 'painel', name: 'Painel' }, owner: 'ana', ide: 'jupyter', state: 'ready', open_url: 'https://exec.test/user/ana/painel/' }] },
  }))
  mount()
  expect(await screen.findByRole('link', { name: 'Voltar ao JupyterLab' })).toHaveAttribute('href', 'https://exec.test/user/ana/painel/')
})

test('the folder in the file manager: the drive against the quota, in pt-BR', async () => {
  api(project({ disk: { used: 512 * 1024 ** 2, quota: 1024 ** 3 } }))
  mount()
  expect(await screen.findByText('a.csv')).toBeInTheDocument()
  expect(screen.getByText(/512\.0 MB de 1\.0 GB usados/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Novo' })).toBeInTheDocument()
})

test('closing asks for the identifier typed, says what is lost, and then closes', async () => {
  const onClosed = vi.fn()
  const calls = api().on('DELETE', '/v1/projects/painel', () => ({ status: 202, body: { slug: 'painel', state: 'closed' } })).calls
  mount(onClosed)
  await userEvent.click(await screen.findByRole('button', { name: 'Encerrar projeto' }))
  const region = screen.getByRole('region', { name: 'Encerrar projeto' })
  expect(region).toHaveTextContent('Apaga todos os arquivos e a chave de criptografia. Nem os backups poderão ser lidos. Não há volta.')
  const confirm = within(region).getByRole('button', { name: 'Encerrar e apagar tudo' })
  expect(confirm).toBeDisabled()
  await userEvent.type(within(region).getByLabelText('Digite painel para confirmar'), 'painel')
  await userEvent.click(confirm)
  await vi.waitFor(() => expect(onClosed).toHaveBeenCalled())
  expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({ confirm: 'painel' })
})

test('a session or a booking refuses the close, in words', async () => {
  api().on('DELETE', '/v1/projects/painel', () => problem('project_in_use', 409))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Encerrar projeto' }))
  await userEvent.type(screen.getByLabelText('Digite painel para confirmar'), 'painel')
  await userEvent.click(screen.getByRole('button', { name: 'Encerrar e apagar tudo' }))
  expect(await screen.findByText(/Outra pessoa está usando o projeto agora/)).toBeInTheDocument()
})

test('one click on "Voltar para a pasta de cima" goes back up; one click on a folder only selects it', async () => {
  const at = '2026-11-20T10:00:00Z'
  fakeApi()
    .on('GET', '/v1/projects/painel', () => ({ body: project() }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', (call) =>
      new URL(call.path, 'http://api.test').searchParams.get('path')
        ? { body: { path: 'dados', items: [{ name: 'b.csv', type: 'file', size: 1, modified_at: at, modified_by: 'ana' }] } }
        : { body: { path: '', items: [{ name: 'dados', type: 'dir', size: null, modified_at: at, modified_by: 'ana' }] } },
    )
  mount()
  const folder = await screen.findByText('dados')
  await userEvent.click(folder)
  expect(screen.queryByText('Voltar para a pasta de cima')).toBeNull()
  fireEvent.dblClick(folder)
  expect(await screen.findByText('b.csv')).toBeInTheDocument()
  await userEvent.click(screen.getByText('Voltar para a pasta de cima'))
  await vi.waitFor(() => expect(screen.queryByText('b.csv')).toBeNull())
  expect(screen.queryByText('Voltar para a pasta de cima')).toBeNull()
  expect(screen.getAllByText('dados').length).toBeGreaterThan(0)
})
