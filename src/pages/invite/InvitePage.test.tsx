import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import InvitePage from './InvitePage'

const TOKEN = 't0k3n-'.padEnd(43, 'x')
const PREVIEW = { project: 'Painel de vendas', invited_by: 'Ana', members: 2, expires_at: '2026-12-10T10:00:00Z' }

function mount(hash = `#${TOKEN}`) {
  window.history.replaceState(null, '', `/scripts/convite${hash}`)
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} path="/convite">
      <Routes>
        <Route path="/convite" element={<InvitePage />} />
        <Route path="/arquivos" element={<p>Arquivos aberto</p>} />
      </Routes>
    </WithShell>,
  )
}

test('who invited and to what; accepting opens the project, the token sent only in bodies', async () => {
  const calls = fakeApi()
    .on('POST', '/v1/invitations/preview', () => ({ body: PREVIEW }))
    .on('POST', '/v1/invitations/accept', () => ({ body: { slug: 'painel', name: 'Painel de vendas' } })).calls
  mount()
  expect(await screen.findByText(/Ana convidou você para/)).toHaveTextContent('Painel de vendas, com 2 membros.')
  // Read once, then gone from the address bar and the history.
  expect(window.location.hash).toBe('')
  await userEvent.click(screen.getByRole('button', { name: 'Aceitar e entrar' }))
  expect(await screen.findByText('Arquivos aberto')).toBeInTheDocument()
  expect(calls.map((c) => [c.path, c.body])).toEqual([
    ['/v1/invitations/preview', { token: TOKEN }],
    ['/v1/invitations/accept', { token: TOKEN }],
  ])
})

test('a used, revoked or expired invitation, or a link without its token', async () => {
  fakeApi().on('POST', '/v1/invitations/preview', () => problem('invitation_invalid', 404))
  mount()
  expect(await screen.findByText(/Este convite não vale mais/)).toBeInTheDocument()
})

test('a link opened without its token asks nothing of the API', async () => {
  const calls = fakeApi().calls
  mount('')
  expect(await screen.findByText(/Este convite não vale mais/)).toBeInTheDocument()
  expect(calls).toEqual([])
})

test('another account than the invited e-mail is told so', async () => {
  fakeApi().on('POST', '/v1/invitations/preview', () => problem('invitation_other_email', 403))
  mount()
  expect(await screen.findByText(/foi enviado para outro e-mail/)).toBeInTheDocument()
})
