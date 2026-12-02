import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import SoftwarePage from './SoftwarePage'
import { expectNoSpinners } from '@/test/spinners'

test('images, a default list edited and saved, and the projects with internet', async () => {
  const lists = { r: ['dplyr'], python: [], node: [] }
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/images', () => ({ body: [{ ide: 'rstudio', image: 'reg/ide-rstudio:abc' }] }))
    .on('GET', '/v1/package-defaults', () => ({ body: lists }))
    .on('PUT', '/v1/admin/package-defaults/r', (call) => ({ body: { ...lists, r: (call.body as { packages: string[] }).packages } }))
    .on('GET', '/v1/admin/projects', () => ({
      body: [
        { slug: 'painel', name: 'Painel', internet_access: true },
        { slug: 'tese', name: 'Tese', internet_access: false },
      ],
    }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <SoftwarePage />
    </WithShell>,
  )
  expect(await screen.findByText('reg/ide-rstudio:abc')).toBeInTheDocument()
  const r = await screen.findByRole('group', { name: 'Pacotes R' })
  expectNoSpinners()
  await userEvent.type(within(r).getByLabelText('Adicionar pacote R'), 'data.table{Enter}')
  await userEvent.click(screen.getByRole('button', { name: 'Salvar lista' }))
  expect(await screen.findByText('Lista salva.')).toBeInTheDocument()
  expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ packages: ['dplyr', 'data.table'] })
  const internet = screen.getByLabelText('Projetos com internet')
  expect(internet).toHaveTextContent('Painel')
  expect(internet).not.toHaveTextContent('Tese')
})
