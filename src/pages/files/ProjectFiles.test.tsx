import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { ProjectFiles } from './ProjectFiles'

const NOW = Date.parse('2026-12-01T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000
const AT = '2026-11-20T10:00:00Z'
const PROJECTS = [
  { slug: 'painel', name: 'Painel de vendas', kind: 'team', members: 2 },
  { slug: 'tese', name: 'Tese', kind: 'individual', members: 1 },
]

function project(changes: Record<string, unknown> = {}) {
  return {
    slug: 'painel',
    name: 'Painel de vendas',
    kind: 'team',
    members: [
      { username: 'ana', display_name: 'Ana' },
      { username: 'bia', display_name: 'Bia' },
    ],
    disk: { used: 512 * 1024 ** 2, quota: 1024 ** 3 },
    last_used_at: '2026-11-24T13:12:00Z',
    expires_at: new Date(NOW + 30 * DAY).toISOString(),
    class: 'normal',
    lock: null,
    ...changes,
  }
}

const ROOT = [
  { name: '.ide', type: 'dir', size: null, modified_at: AT, modified_by: 'ana' },
  { name: 'vendas.csv', type: 'file', size: 2048, modified_at: AT, modified_by: 'bia' },
  { name: 'dados', type: 'dir', size: null, modified_at: AT, modified_by: 'ana' },
  { name: 'analise.ipynb', type: 'file', size: 10, modified_at: AT, modified_by: 'ana' },
]

function api(detail = project()) {
  return fakeApi()
    .on('GET', '/v1/projects/painel', () => ({ body: detail }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', (call) =>
      call.path.endsWith('path=dados')
        ? { body: { path: 'dados', items: [{ name: '2025', type: 'dir', size: null, modified_at: AT, modified_by: 'ana' }] } }
        : call.path.endsWith('path=dados%2F2025')
          ? { body: { path: 'dados/2025', items: [] } }
          : { body: { path: '', items: ROOT } },
    )
}

function mount({ path = '', onPath = vi.fn(), onClosed = vi.fn(), notify = vi.fn() } = {}) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test', notify })}>
      <ProjectFiles projects={PROJECTS} slug="painel" path={path} onPath={onPath} onProject={vi.fn()} onClosed={onClosed} now={NOW} />
    </WithShell>,
  )
  return { onPath, onClosed, notify }
}

const rows = async (wait?: { timeout: number }) => {
  const table = await screen.findByRole('table', { name: 'Itens da pasta' }, wait)
  await within(table).findByText('vendas.csv')
  return within(table).getAllByRole('row').slice(1)
}

test('folders first, the IDE folder hidden; a click selects, a double click opens a folder', async () => {
  api()
  const { onPath } = mount()
  const [first, second, third] = await rows()
  expect(first).toHaveTextContent('dados')
  expect(second).toHaveTextContent('analise.ipynb')
  expect(third).toHaveTextContent('vendas.csv')
  expect(third).toHaveTextContent('2,0 KB')
  expect(screen.queryByText('.ide')).toBeNull()

  await userEvent.click(third)
  expect(screen.getByRole('toolbar', { name: 'Itens selecionados' })).toHaveTextContent('1 selecionado')
  fireEvent.click(second, { ctrlKey: true })
  expect(screen.getByRole('toolbar', { name: 'Itens selecionados' })).toHaveTextContent('2 selecionados')

  await userEvent.dblClick(first)
  expect(onPath).toHaveBeenCalledWith('dados')
})

test('a clicked row takes the keyboard: Enter opens like a double click, Delete asks to delete', async () => {
  api()
  const { onPath } = mount()
  const [first, , third] = await rows()
  await userEvent.click(first)
  await userEvent.keyboard('{Enter}')
  expect(onPath).toHaveBeenCalledWith('dados')

  await userEvent.click(third)
  await userEvent.keyboard('{Delete}')
  expect(await screen.findByRole('dialog', { name: 'Apagar "vendas.csv"?' })).toBeInTheDocument()
})

test('Home and End pick the first and last item, Shift extends', async () => {
  api()
  mount()
  const [, notebook] = await rows()
  await userEvent.click(notebook)
  await userEvent.keyboard('{End}')
  const bar = () => screen.getByRole('toolbar', { name: 'Itens selecionados' })
  expect(screen.getByRole('row', { selected: true })).toHaveTextContent('vendas.csv')
  await userEvent.keyboard('{Shift>}{Home}{/Shift}')
  expect(bar()).toHaveTextContent('3 selecionados')
  await userEvent.keyboard('{Home}')
  expect(screen.getByRole('row', { selected: true })).toHaveTextContent('dados')
})

test('Ctrl+X then Ctrl+V in another folder moves there; pasting where they are only says so', async () => {
  const calls = api().on('POST', '/v1/projects/painel/files/move', () => ({ status: 200, body: { count: 1 } })).calls
  const notify = vi.fn()
  const view = (path: string) => (
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test', notify })}>
      <ProjectFiles projects={PROJECTS} slug="painel" path={path} onPath={vi.fn()} onProject={vi.fn()} onClosed={vi.fn()} now={NOW} />
    </WithShell>
  )
  const { rerender } = render(view(''))
  const [, , csv] = await rows()
  await userEvent.click(csv)
  await userEvent.keyboard('{Control>}x{/Control}')
  expect(notify).toHaveBeenCalledWith('"vendas.csv" recortado. Abra a pasta de destino e use Ctrl+V.', 'info')
  await userEvent.keyboard('{Control>}v{/Control}')
  expect(notify).toHaveBeenLastCalledWith(expect.stringMatching(/^Abra outra pasta para colar/), 'info')
  expect(calls.some((c) => c.path.endsWith('/move'))).toBe(false)

  rerender(view('dados'))
  await userEvent.click(await screen.findByText('2025'))
  await userEvent.keyboard('{Control>}v{/Control}')
  await vi.waitFor(() => expect(calls.find((c) => c.path.endsWith('/move'))?.body).toEqual({ paths: ['vendas.csv'], to: 'dados' }))
})

test('going up is one click: the breadcrumb or the back arrow', async () => {
  api()
  const { onPath } = mount({ path: 'dados/2025' })
  const crumbs = await screen.findByRole('navigation', { name: 'Caminho' })
  expect(crumbs).toHaveTextContent('Painel de vendas')
  await userEvent.click(within(crumbs).getByRole('button', { name: 'dados' }))
  expect(onPath).toHaveBeenLastCalledWith('dados')
  await userEvent.click(within(crumbs).getByRole('button', { name: 'Painel de vendas' }))
  expect(onPath).toHaveBeenLastCalledWith('')
  await userEvent.click(screen.getByRole('button', { name: 'Pasta de cima' }))
  expect(onPath).toHaveBeenLastCalledWith('dados')
})

test('Novo › Nova pasta creates it where you are', async () => {
  const calls = api().on('POST', '/v1/projects/painel/files/folders', () => ({ status: 201, body: {} })).calls
  const { notify } = mount()
  await rows()
  await userEvent.click(screen.getByRole('button', { name: 'Novo' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Nova pasta' }))
  const name = screen.getByRole('textbox', { name: 'Nome' })
  await userEvent.clear(name)
  await userEvent.type(name, '.oculta')
  await userEvent.click(screen.getByRole('button', { name: 'Criar' }))
  expect(screen.getByText('Não pode ser vazio, começar com ponto nem ter barra.')).toBeInTheDocument()
  await userEvent.clear(name)
  await userEvent.type(name, 'resultados{Enter}')
  await vi.waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ path: 'resultados' }))
  expect(notify).toHaveBeenCalledWith('Pasta "resultados" criada.', 'success')
})

test('right click: rename (F2 too) and delete, with the API refusal said', async () => {
  const calls = api()
    .on('POST', '/v1/projects/painel/files/rename', () => ({ status: 200, body: {} }))
    .on('POST', '/v1/projects/painel/files/delete', () => problem('already_exists', 409)).calls
  const { notify } = mount()
  const [, notebook] = await rows()
  fireEvent.contextMenu(notebook, { clientX: 100, clientY: 100 })
  await userEvent.click(await screen.findByRole('menuitem', { name: /Renomear/ }))
  const name = screen.getByRole('textbox', { name: 'Nome' })
  await userEvent.clear(name)
  await userEvent.type(name, 'modelo.ipynb{Enter}')
  await vi.waitFor(() =>
    expect(calls.find((c) => c.path.endsWith('/rename'))?.body).toEqual({ path: 'analise.ipynb', new_name: 'modelo.ipynb' }),
  )

  const [, , csv] = await rows()
  await userEvent.click(csv)
  fireEvent.keyDown(csv, { key: 'Delete' })
  const dialog = await screen.findByRole('dialog', { name: 'Apagar "vendas.csv"?' })
  expect(dialog).toHaveTextContent('Não há lixeira')
  expect(dialog).not.toHaveTextContent('pasta')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Apagar' }))
  await vi.waitFor(() => expect(calls.find((c) => c.path.endsWith('/delete'))?.body).toEqual({ paths: ['vendas.csv'] }))
  expect(notify).toHaveBeenCalledWith('Já existe um arquivo ou pasta com esse nome aqui.', 'error')
})

test('the delete warning speaks of contents only when a folder goes', async () => {
  api()
  mount()
  const [dados, notebook] = await rows()
  await userEvent.click(dados)
  fireEvent.keyDown(dados, { key: 'Delete' })
  const one = await screen.findByRole('dialog', { name: 'Apagar "dados"?' })
  expect(one).toHaveTextContent('A pasta vai com tudo o que tem dentro. Não há lixeira')
  await userEvent.click(within(one).getByRole('button', { name: 'Cancelar' }))

  fireEvent.click(notebook, { shiftKey: true })
  fireEvent.keyDown(notebook, { key: 'Delete' })
  const two = await screen.findByRole('dialog', { name: 'Apagar 2 itens?' })
  expect(two).toHaveTextContent('A pasta vai com tudo o que tem dentro.')
})

test('select all and move: browse into a folder and "Mover aqui"', async () => {
  const calls = api().on('POST', '/v1/projects/painel/files/move', () => ({ status: 200, body: { count: 2 } })).calls
  mount()
  const [, notebook, csv] = await rows()
  await userEvent.click(notebook)
  fireEvent.click(csv, { shiftKey: true })
  await userEvent.click(screen.getByRole('button', { name: 'Mover' }))
  const dialog = await screen.findByRole('dialog', { name: 'Mover 2 itens' })
  expect(within(dialog).getByRole('button', { name: 'Mover aqui' })).toBeDisabled()
  await userEvent.click(await within(dialog).findByRole('button', { name: 'dados' }))
  await userEvent.click(await within(dialog).findByRole('button', { name: '2025' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Mover aqui' }))
  await vi.waitFor(() =>
    expect(calls.find((c) => c.path.endsWith('/move'))?.body).toEqual({ paths: ['analise.ipynb', 'vendas.csv'], to: 'dados/2025' }),
  )
})

test("another person's session: the band, no rename, move or delete; Novo stays", async () => {
  api(project({ lock: { session_id: 's1', username: 'bia', by: 'Bia', state: 'ready', until: '2026-12-01T19:00:00Z' } }))
  mount()
  expect(await screen.findByText(/^Bia está com uma sessão neste projeto até/)).toBeInTheDocument()
  const [, , csv] = await rows()
  await userEvent.click(csv)
  const bar = screen.getByRole('toolbar', { name: 'Itens selecionados' })
  expect(within(bar).queryByRole('button', { name: 'Apagar' })).toBeNull()
  expect(within(bar).queryByRole('button', { name: 'Mover' })).toBeNull()
  fireEvent.contextMenu(csv, { clientX: 10, clientY: 10 })
  expect(await screen.findByText(/voltam quando a sessão de quem está no projeto terminar/)).toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: 'Renomear F2' })).toBeNull()
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Novo' })).toBeEnabled())
})

test('details without content: type, size, who changed it, and the project when nothing is picked', async () => {
  api()
  mount()
  const [, , csv] = await rows()
  await userEvent.click(screen.getByRole('button', { name: 'Detalhes' }))
  const pane = screen.getByRole('complementary', { name: 'Detalhes' })
  expect(pane).toHaveTextContent('Equipe com 2 pessoas')
  expect(pane).toHaveTextContent('Itens nesta pasta3')
  await userEvent.click(csv)
  expect(pane).toHaveTextContent('Planilha')
  expect(pane).toHaveTextContent('Porbia')
  expect(pane).toHaveTextContent('Para ver o conteúdo, abra o projeto numa sessão de IDE.')
  expect(screen.getByLabelText('Espaço do projeto')).toHaveTextContent('512 MB de 1,0 GB usados')
})

test('the retention band from seven days before, and the open IDE one click away', async () => {
  api(project({ expires_at: new Date(NOW + 6 * DAY).toISOString() })).on('GET', '/v1/sessions', () => ({
    body: {
      items: [
        { id: 's9', project: { slug: 'painel', name: 'Painel' }, owner: 'ana', ide: 'jupyter', state: 'ready', open_url: 'https://exec.test/user/ana/painel/' },
      ],
    },
  }))
  mount()
  expect(await screen.findByText(/será apagado em 6 dias por falta de uso/)).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Voltar ao JupyterLab' })).toHaveAttribute('href', 'https://exec.test/user/ana/painel/')
})

test('closing asks for the identifier typed, says what is lost, and then closes', async () => {
  const calls = api().on('DELETE', '/v1/projects/painel', () => ({ status: 202, body: { slug: 'painel', state: 'closed' } })).calls
  const { onClosed } = mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Encerrar projeto' }))
  const region = screen.getByRole('region', { name: 'Encerrar projeto' })
  await userEvent.type(within(region).getByLabelText('Digite painel para confirmar'), 'painel')
  await userEvent.click(within(region).getByRole('button', { name: 'Encerrar e apagar tudo' }))
  await vi.waitFor(() => expect(onClosed).toHaveBeenCalled())
  expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({ confirm: 'painel' })
})

test('with items picked the path stays, and password managers are told to keep out of the fields', async () => {
  api()
  const { onPath } = mount({ path: 'dados' })
  const crumbs = await screen.findByRole('navigation', { name: 'Caminho' })
  await userEvent.click(await screen.findByText('2025'))
  expect(screen.getByRole('toolbar', { name: 'Itens selecionados' })).toHaveTextContent('1 selecionado')
  await userEvent.click(within(crumbs).getByRole('button', { name: 'Painel de vendas' }))
  expect(onPath).toHaveBeenLastCalledWith('')
  expect(screen.getByRole('textbox', { name: 'Buscar nesta pasta' })).toHaveAttribute('data-1p-ignore', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Novo' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Nova pasta' }))
  const name = screen.getByRole('textbox', { name: 'Nome' })
  expect(name).toHaveAttribute('data-1p-ignore', 'true')
  expect(name).toHaveAttribute('autocomplete', 'off')
})

test('the selection bar has its row all the time: the count before, the actions after', async () => {
  api()
  mount()
  const [, , csv] = await rows()
  expect(screen.getByText('3 itens')).toBeInTheDocument()
  expect(screen.queryByRole('toolbar', { name: 'Itens selecionados' })).toBeNull()
  await userEvent.click(csv)
  expect(screen.getByRole('toolbar', { name: 'Itens selecionados' })).toBeInTheDocument()
  expect(screen.queryByText('3 itens')).toBeNull()
})

test('while a folder opens, the last one stays faded and inert, and nothing navigates', async () => {
  api()
  const answer = globalThis.fetch
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('path=dados')) await held
    return answer(input, init)
  })
  const onPath = vi.fn()
  const view = (path: string) => (
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <ProjectFiles projects={PROJECTS} slug="painel" path={path} onPath={onPath} onProject={vi.fn()} onClosed={vi.fn()} now={NOW} />
    </WithShell>
  )
  const { rerender } = render(view(''))
  const [dados] = await rows()
  rerender(view('dados'))

  expect(screen.getByRole('progressbar', { name: 'Abrindo pasta' })).toBeInTheDocument()
  expect(dados.closest('[inert]')).not.toBeNull()
  expect(screen.getByRole('button', { name: 'Pasta de cima' })).toBeDisabled()
  expect(within(screen.getByRole('navigation', { name: 'Caminho' })).getByRole('button', { name: 'Painel de vendas' })).toBeDisabled()
  expect(within(screen.getByRole('navigation', { name: 'Projetos' })).getByRole('button', { name: 'Tese' })).toBeDisabled()
  fireEvent.doubleClick(dados)
  fireEvent.keyDown(screen.getByLabelText('Conteúdo de dados'), { key: 'Backspace' })
  expect(onPath).not.toHaveBeenCalled()

  release()
  const table = await screen.findByRole('table', { name: 'Itens da pasta' })
  await within(table).findByText('2025')
  expect(screen.queryByRole('progressbar', { name: 'Abrindo pasta' })).toBeNull()
  expect(table.closest('[inert]')).toBeNull()
  expect(screen.getByRole('button', { name: 'Pasta de cima' })).toBeEnabled()
})

test('a project still being prepared waits, then lists by itself', async () => {
  let ready = false
  fakeApi()
    .on('GET', '/v1/projects/painel', () => ({ body: project() }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [] } }))
    .on('GET', '/v1/projects/painel/files', () => (ready ? { body: { path: '', items: ROOT } } : problem('project_preparing', 409)))
  mount()
  expect(await screen.findByRole('status')).toHaveTextContent('Preparando o projeto…')
  expect(screen.queryByText(/Não encontrado/)).toBeNull()
  ready = true
  expect(await rows({ timeout: 7000 })).toHaveLength(3)
}, 10000)
