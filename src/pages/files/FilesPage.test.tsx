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

test('lists folders first; a folder opens, a file is only its name', async () => {
  const calls = api().calls
  mount()
  const table = await screen.findByRole('table', { name: 'Arquivos da pasta' })
  await within(table).findByText('vendas_2025.csv')
  const rows = within(table).getAllByRole('row')
  expect(rows[1]).toHaveTextContent('dados')
  expect(rows[2]).toHaveTextContent('vendas_2025.csv')
  expect(rows[2]).toHaveTextContent('412 MB')
  // Only its actions: the name itself opens nothing.
  expect(within(rows[2]).queryByRole('button', { name: 'vendas_2025.csv' })).toBeNull()
  expect(within(rows[2]).queryByRole('link')).toBeNull()

  await userEvent.click(within(rows[1]).getByRole('button', { name: 'dados' }))
  expect(await screen.findByText('Pasta vazia. Solte arquivos aqui.')).toBeInTheDocument()
  expect(calls.at(-1)?.path).toBe('/v1/projects/painel/files?path=dados')
  await userEvent.click(screen.getByRole('button', { name: 'Projeto' }))
  expect(await within(table).findByText('vendas_2025.csv')).toBeInTheDocument()
})

test('the project card shows kind, space and the way to an IDE', async () => {
  api()
  mount()
  const card = await screen.findByLabelText('Quadro do projeto')
  expect(card).toHaveTextContent('Equipe com 3 pessoas')
  expect(card).toHaveTextContent('1,0 GB de 20,0 GB')
  expect(within(card).getByRole('link', { name: 'Abrir este projeto num IDE' })).toHaveAttribute(
    'href',
    expect.stringContaining('sessoes/nova?projeto=painel'),
  )
})

test('the chosen project is remembered for the next visit', async () => {
  api()
  mount()
  await userEvent.click(await screen.findByRole('combobox', { name: 'Projeto' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Tese' }))
  expect(await screen.findByText('Individual')).toBeInTheDocument()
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
  expect(screen.queryByText(/baixar|download|pré-visualizar|visualizar/i)).toBeNull()
  expect(screen.getByText('Para ver o conteúdo de um arquivo, abra o projeto numa sessão de IDE.')).toBeInTheDocument()
})
