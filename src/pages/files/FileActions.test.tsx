import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { FileTable } from './FileTable'

const NOW = '2026-11-20T10:00:00Z'
type Item = { name: string; type: 'file' | 'dir'; size: number | null; modified_at: string; modified_by: string }

function folder(items: Item[]) {
  const state = { items }
  const api = fakeApi().on('GET', '/v1/projects/painel/files', (call) => {
    const path = new URLSearchParams(call.path.split('?')[1]).get('path') ?? ''
    return { body: { path, items: path ? [] : state.items } }
  })
  return { api, state }
}

const file = (name: string): Item => ({ name, type: 'file', size: 10, modified_at: NOW, modified_by: 'ana' })
const dir = (name: string): Item => ({ name, type: 'dir', size: null, modified_at: NOW, modified_by: 'ana' })

function mount(locked = false) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <FileTable slug="painel" path="" locked={locked} onOpenFolder={() => {}} />
    </WithShell>,
  )
}

test('rename in the row: Enter saves, Esc cancels, a bad name never reaches the API', async () => {
  const { api, state } = folder([file('a.csv')])
  api.on('POST', '/v1/projects/painel/files/rename', (call) => {
    state.items = [file((call.body as { new_name: string }).new_name)]
    return { body: {} }
  })
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Renomear a.csv' }))
  const input = screen.getByRole('textbox', { name: 'Novo nome de a.csv' })
  await userEvent.clear(input)
  await userEvent.type(input, '.oculto{Enter}')
  expect(screen.getByText('Nomes não podem ter / nem começar com ponto.')).toBeInTheDocument()
  expect(api.calls.some((c) => c.method === 'POST')).toBe(false)

  await userEvent.clear(input)
  await userEvent.type(input, 'b.csv{Enter}')
  expect(await screen.findByText('b.csv')).toBeInTheDocument()
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ path: 'a.csv', new_name: 'b.csv' })

  await userEvent.click(screen.getByRole('button', { name: 'Renomear b.csv' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Novo nome de b.csv' }), 'x{Escape}')
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('delete asks in the row; a folder warns that everything inside goes', async () => {
  const { api, state } = folder([dir('brutos'), file('a.csv')])
  api.on('POST', '/v1/projects/painel/files/delete', (call) => {
    const gone = (call.body as { paths: string[] }).paths
    state.items = state.items.filter((i) => !gone.includes(i.name))
    return { body: { count: 1 } }
  })
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Apagar brutos' }))
  expect(screen.getByText('Apagar a pasta e tudo dentro?')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Não' }))
  await userEvent.click(screen.getByRole('button', { name: 'Apagar a.csv' }))
  expect(screen.getByText('Apagar?')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Apagar' }))
  await screen.findByRole('button', { name: 'Apagar brutos' })
  expect(screen.queryByText('a.csv')).toBeNull()
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ paths: ['a.csv'] })
})

test('a new folder gets a free name and opens for renaming', async () => {
  const { api, state } = folder([dir('Nova pasta')])
  api.on('POST', '/v1/projects/painel/files/folders', (call) => {
    state.items = [...state.items, dir((call.body as { path: string }).path)]
    return { status: 201, body: {} }
  })
  mount()
  // The toolbar's button comes before the table, where a folder of that name already is.
  await screen.findByRole('table')
  await userEvent.click(screen.getAllByRole('button', { name: 'Nova pasta' })[0])
  expect(await screen.findByRole('textbox', { name: 'Novo nome de Nova pasta 2' })).toHaveValue('Nova pasta 2')
})

test('move picks a folder in a dialog', async () => {
  const { api } = folder([dir('brutos'), file('a.csv')])
  api.on('POST', '/v1/projects/painel/files/move', () => ({ body: { count: 1 } }))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Mover a.csv' }))
  const dialog = screen.getByRole('dialog', { name: 'Mover a.csv' })
  expect(within(dialog).getByRole('button', { name: 'Mover para cá' })).toBeDisabled()
  await userEvent.click(await within(dialog).findByRole('button', { name: 'brutos' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Mover para cá' }))
  expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ paths: ['a.csv'], to: 'brutos' })
})

test('another person in session: the API refuses and the table says why; locked disables the actions', async () => {
  const { api } = folder([file('a.csv')])
  api.on('POST', '/v1/projects/painel/files/delete', () => problem('project_in_use', 409))
  mount()
  await userEvent.click(await screen.findByRole('button', { name: 'Apagar a.csv' }))
  await userEvent.click(screen.getByRole('button', { name: 'Apagar' }))
  expect(await screen.findByText(/Outra pessoa está usando o projeto agora/)).toBeInTheDocument()
})

test('while locked, rename, move and delete are off', async () => {
  folder([file('a.csv')])
  mount(true)
  for (const action of ['Renomear', 'Mover', 'Apagar']) {
    expect(await screen.findByRole('button', { name: `${action} a.csv` })).toBeDisabled()
  }
})
