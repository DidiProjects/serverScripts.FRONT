import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { fakeShell } from '@/standalone/FakeShell'
import App from './App'
import { manifest } from './manifest'

function mount(shell = fakeShell()) {
  render(
    <MemoryRouter>
      <App shell={shell} />
    </MemoryRouter>,
  )
}

test('the shell mounts the App with its context', () => {
  mount()
  expect(screen.getByRole('heading', { name: 'serverScripts' })).toBeInTheDocument()
})

test('a contract the remote does not know asks for a reload', () => {
  mount({ ...fakeShell(), contract: 2 as never })
  expect(screen.getByText('Atualize a página para usar o Scripts.')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'serverScripts' })).not.toBeInTheDocument()
})

test('the manifest shows the product to project members and the admin', () => {
  expect(manifest.visibleWhen(['exec-proj-painel'])).toBe(true)
  expect(manifest.visibleWhen(['serverscripts:admin'])).toBe(true)
  expect(manifest.visibleWhen(['trem:linkedinho'])).toBe(false)
  expect(manifest.adminWhen(['serverscripts:admin'], true)).toBe(true)
  expect(manifest.adminWhen(['serverscripts:admin'], false)).toBe(false)
})
