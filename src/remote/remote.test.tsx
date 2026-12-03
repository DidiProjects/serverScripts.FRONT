import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import App from './App'
import { manifest } from './manifest'

function mount(shell = fakeShell({ apiBaseUrl: 'http://api.test' })) {
  render(
    <MemoryRouter>
      <App shell={shell} />
    </MemoryRouter>,
  )
}

test('the shell mounts the App, which opens on Arquivos with the shell context', async () => {
  fakeApi().on('GET', '/v1/me', () => ({ body: { username: 'ana', display_name: 'Ana', is_admin: false, projects: [] } }))
  mount()
  expect(await screen.findByText('Você ainda não tem projetos')).toBeInTheDocument()
})

test('a contract the remote does not know asks for a reload', () => {
  mount({ ...fakeShell(), contract: 2 as never })
  expect(screen.getByText('Atualize a página para usar o Servidor.')).toBeInTheDocument()
})

test('the manifest shows the product to its users and the admin, never by a project group', () => {
  expect(manifest.visibleWhen(['serverscripts:user'])).toBe(true)
  expect(manifest.visibleWhen(['serverscripts:admin'])).toBe(true)
  expect(manifest.visibleWhen(['exec-proj-painel'])).toBe(false)
  expect(manifest.visibleWhen(['trem:linkedinho'])).toBe(false)
  expect(manifest.adminWhen(['serverscripts:admin'], true)).toBe(true)
  expect(manifest.adminWhen(['serverscripts:admin'], false)).toBe(false)
})
