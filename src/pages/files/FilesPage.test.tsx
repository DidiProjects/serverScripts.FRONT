import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import FilesPage from './FilesPage'

const ME = {
  username: 'ana',
  display_name: 'Ana',
  is_admin: false,
  projects: [
    { slug: 'painel', name: 'Painel de vendas', kind: 'team', members: 3 },
    { slug: 'tese', name: 'Tese', kind: 'individual', members: 1 },
  ],
}
const PROJECT = {
  slug: 'painel',
  name: 'Painel de vendas',
  kind: 'team',
  members: [
    { username: 'ana', display_name: 'Ana' },
    { username: 'bia', display_name: 'Bia' },
    { username: 'caio', display_name: 'Caio' },
  ],
  disk: { used: 1024 ** 3, quota: 20 * 1024 ** 3 },
  last_used_at: '2026-11-24T13:12:00Z',
  expires_at: '2026-12-24T13:12:00Z',
  class: 'normal',
  lock: null,
}
const ROOT = {
  path: '',
  items: [
    { name: 'vendas_2025.csv', type: 'file', size: 432013312, modified_at: '2026-11-20T10:00:00Z', modified_by: 'ana' },
    { name: 'dados', type: 'dir', size: null, modified_at: '2026-11-21T10:00:00Z', modified_by: 'bia' },
  ],
}

function api() {
  return fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/projects/painel', () => ({ body: PROJECT }))
    .on('GET', '/v1/projects/tese', () => ({ body: { ...PROJECT, slug: 'tese', name: 'Tese', kind: 'individual' } }))
    .on('GET', '/v1/projects/painel/files', (call) =>
      call.path.endsWith('path=dados') ? { body: { path: 'dados', items: [] } } : { body: ROOT },
    )
    .on('GET', '/v1/projects/tese/files', () => ({ body: { path: '', items: [] } }))
}

function mount(path = '/arquivos') {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path={path}>
      <FilesPage />
    </WithShell>,
  )
}

beforeEach(() => localStorage.clear())

test('the explorer: the projects on the rail, folders first, the space against the quota', async () => {
  api()
  mount()
  const table = await screen.findByRole('table', { name: 'Itens da pasta' })
  const [, first, second] = await within(table).findAllByRole('row')
  expect(first).toHaveTextContent('dados')
  expect(second).toHaveTextContent('vendas_2025.csv')
  expect(second).toHaveTextContent('412 MB')
  const nav = screen.getByRole('navigation', { name: 'Projetos' })
  expect(within(nav).getByRole('button', { name: 'Painel de vendas' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByLabelText('Espaço do projeto')).toHaveTextContent('1,0 GB de 20,0 GB usados')
})

test('a folder opened goes in the URL, so the browser can go back; the project is remembered', async () => {
  const calls = api().calls
  mount()
  const table = await screen.findByRole('table', { name: 'Itens da pasta' })
  await userEvent.dblClick(await within(table).findByText('dados'))
  expect(await screen.findByText('Pasta vazia')).toBeInTheDocument()
  expect(calls.at(-1)?.path).toBe('/v1/projects/painel/files?path=dados')
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Projetos' })).getByRole('button', { name: 'Tese' }))
  await vi.waitFor(() => expect(calls.some((c) => c.path.startsWith('/v1/projects/tese/files'))).toBe(true))
  expect(localStorage.getItem('scripts.lastProject')).toBe('tese')
})

test('no project, and nothing that opens or downloads a file anywhere', async () => {
  fakeApi().on('GET', '/v1/me', () => ({ body: { ...ME, projects: [] } }))
  mount()
  expect(await screen.findByText(/Você ainda não participa de nenhum projeto/)).toBeInTheDocument()
})

test('the page never offers to open, preview or download a file', async () => {
  api()
  mount()
  await screen.findByText('vendas_2025.csv')
  expect(screen.queryByText(/baixar|download|pré-visualizar|visualizar|copiar/i)).toBeNull()
  await userEvent.dblClick(screen.getByText('vendas_2025.csv'))
  expect(screen.queryByRole('dialog')).toBeNull()
})
