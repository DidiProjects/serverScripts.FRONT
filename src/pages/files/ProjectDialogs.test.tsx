import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import type { ProjectDetail } from '@/services/projects'
import { ShareDialog } from './ProjectDialogs'

const PROJECT: ProjectDetail = {
  slug: 'painel',
  name: 'Painel de vendas',
  kind: 'team',
  members: [
    { username: 'ana', display_name: 'Ana' },
    { username: 'bia', display_name: 'Bia' },
  ],
  disk: { used: 0, quota: 1 },
  last_used_at: '2026-12-01T10:00:00Z',
  expires_at: '2026-12-31T10:00:00Z',
  class: 'normal',
  lock: null,
}
const PENDING = { id: 'i1', email: 'caio@example.org', invited_by: 'Ana', created_at: '2026-12-03T10:00:00Z', expires_at: '2026-12-10T10:00:00Z' }
const LINK = 'https://web.test/scripts/convite#t0k3n'

function mount(project = PROJECT, notify = vi.fn()) {
  const done = { changed: vi.fn(), left: vi.fn() }
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test', notify })}>
      <ShareDialog project={project} onChanged={done.changed} onLeft={done.left} onClose={vi.fn()} />
    </WithShell>,
  )
  return done
}

test('members, pending invitations, and a new one with its link to copy', async () => {
  const invitations = [PENDING]
  const calls = fakeApi()
    .on('GET', '/v1/projects/painel/invitations', () => ({ body: invitations }))
    .on('POST', '/v1/projects/painel/invitations', (call) => {
      const sent = { ...PENDING, id: 'i2', email: (call.body as { email: string }).email.toLowerCase() }
      invitations.push(sent)
      return { status: 201, body: { ...sent, link: LINK } }
    }).calls
  const writeText = vi.fn(async () => {})
  Object.assign(navigator, { clipboard: { writeText } })
  const notify = vi.fn()
  mount(PROJECT, notify)

  const dialog = await screen.findByRole('dialog', { name: 'Compartilhar “Painel de vendas”' })
  expect(within(dialog).getByRole('list', { name: 'Membros' })).toHaveTextContent('Ana (você)')
  expect(await within(dialog).findByText('caio@example.org')).toBeInTheDocument()

  await userEvent.type(within(dialog).getByLabelText('Convidar por e-mail ou usuário'), 'Duda@Example.org')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Convidar' }))
  expect(await within(dialog).findByText(/Convite enviado para duda@example.org/)).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ email: 'Duda@Example.org' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Copiar link' }))
  expect(writeText).toHaveBeenCalledWith(LINK)
  expect(notify).toHaveBeenCalledWith('Link copiado.', 'success')
  // The link is never listed again: pending invitations show only the e-mail and the date.
  expect(await within(dialog).findByText('duda@example.org')).toBeInTheDocument()
  expect(within(dialog).queryByText(LINK)).toBeNull()
})

test('a refused invitation says why; revoking asks the API', async () => {
  const calls = fakeApi()
    .on('GET', '/v1/projects/painel/invitations', () => ({ body: [PENDING] }))
    .on('POST', '/v1/projects/painel/invitations', () => problem('invalid_request', 422, { fields: { email: 'pending' } }))
    .on('DELETE', '/v1/projects/painel/invitations/i1', () => ({ status: 204 })).calls
  mount()
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(within(dialog).getByLabelText('Convidar por e-mail ou usuário'), 'caio@example.org')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Convidar' }))
  expect(await within(dialog).findByText(/Já há um convite pendente para essa pessoa/)).toBeInTheDocument()
  await userEvent.click(await within(dialog).findByRole('button', { name: 'Cancelar convite de caio@example.org' }))
  await vi.waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
})

test('leaving asks first, and a session of yours in the project holds you there', async () => {
  let held = true
  fakeApi()
    .on('GET', '/v1/projects/painel/invitations', () => ({ body: [] }))
    .on('POST', '/v1/projects/painel/leave', () => (held ? problem('project_in_use', 409) : { status: 204 }))
  const done = mount()
  const dialog = await screen.findByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Sair do projeto' }))
  await userEvent.click(within(dialog).getByRole('button', { name: 'Sair' }))
  expect(await within(dialog).findByText(/Você tem uma sessão aberta, na fila ou marcada/)).toBeInTheDocument()
  expect(done.left).not.toHaveBeenCalled()
  held = false
  await userEvent.click(within(dialog).getByRole('button', { name: 'Sair' }))
  await vi.waitFor(() => expect(done.left).toHaveBeenCalled())
})

test('the only member cannot leave: closing is the way out', async () => {
  fakeApi().on('GET', '/v1/projects/painel/invitations', () => ({ body: [] }))
  mount({ ...PROJECT, members: [PROJECT.members[0]] })
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText('Você é o único membro.')).toBeInTheDocument()
  expect(within(dialog).queryByRole('button', { name: 'Sair do projeto' })).toBeNull()
})

test('a username gets an invitation answered in the platform, with no link', async () => {
  const calls = fakeApi()
    .on('GET', '/v1/projects/painel/invitations', () => ({ body: [] }))
    .on('POST', '/v1/projects/painel/invitations', () => ({
      status: 201,
      body: { ...PENDING, id: 'i3', email: null, username: 'caio', link: null },
    })).calls
  mount()
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(within(dialog).getByLabelText('Convidar por e-mail ou usuário'), 'caio')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Convidar' }))
  expect(await within(dialog).findByText(/A pessoa vê o convite ao entrar no Servidor; ele vale por 2 dias/)).toBeInTheDocument()
  expect(within(dialog).queryByRole('button', { name: 'Copiar link' })).toBeNull()
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ username: 'caio' })
})

test('revoking the invitation just sent takes its notice away', async () => {
  const invitations: Record<string, unknown>[] = []
  fakeApi()
    .on('GET', '/v1/projects/painel/invitations', () => ({ body: invitations }))
    .on('POST', '/v1/projects/painel/invitations', () => {
      const sent = { ...PENDING, id: 'i4', email: null, username: 'caio' }
      invitations.push(sent)
      return { status: 201, body: { ...sent, link: null } }
    })
    .on('DELETE', '/v1/projects/painel/invitations/i4', () => {
      invitations.pop()
      return { status: 204 }
    })
  mount()
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(within(dialog).getByLabelText('Convidar por e-mail ou usuário'), 'caio')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Convidar' }))
  expect(await within(dialog).findByText(/Convite enviado para caio/)).toBeInTheDocument()
  await userEvent.click(await within(dialog).findByRole('button', { name: 'Cancelar convite de caio' }))
  await vi.waitFor(() => expect(within(dialog).queryByText(/Convite enviado para caio/)).toBeNull())
})
