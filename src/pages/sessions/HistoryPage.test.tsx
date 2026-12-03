import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@/services/sessions'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { ME } from '@/test/me'
import HistoryPage from './HistoryPage'

function ended(changes: Partial<Session> = {}): Session {
  return {
    id: 'old',
    project: { slug: 'painel', name: 'Painel' },
    owner: 'ana',
    ide: 'rstudio',
    cpus: 8,
    memory_mb: 8 * 2457,
    hours: 3,
    duration: 'PT3H',
    internet: false,
    mode: 'asap',
    state: 'ended',
    end_reason: 'time_limit',
    queue: null,
    preparation: null,
    starts_at: '2026-12-02T14:05:00Z',
    ends_at: '2026-12-02T17:05:00Z',
    open_url: null,
    usage: { max_memory_mb: 2150, avg_cpus: 1.6 },
    oversized: true,
    ...changes,
  }
}

test('what ended, with real use against what was asked; project and period narrow it', async () => {
  const calls = fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/sessions', () => ({ body: { items: [ended(), ended({ id: 'b', usage: null, oversized: null })] } }))
    .calls
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <HistoryPage />
    </WithShell>,
  )
  const table = await screen.findByRole('table', { name: 'Histórico' })
  expect(screen.getByRole('tab', { name: 'Histórico' })).toHaveAttribute('aria-selected', 'true')
  const [, first, second] = within(table).getAllByRole('row')
  expect(first).toHaveTextContent('Pediu mais que o necessário')
  expect(within(first).getByRole('progressbar', { name: /memória: 11% do pedido/ })).toBeInTheDocument()
  expect(first).toHaveTextContent('3 h')
  expect(first).toHaveTextContent('o tempo pedido acabou')
  expect(second).toHaveTextContent('chega em alguns minutos')
  expect(screen.getByText(/de sessão no período/)).toHaveTextContent('6 h')

  await userEvent.click(screen.getByRole('combobox', { name: 'Projeto' }))
  await userEvent.click(await screen.findByRole('option', { name: 'Painel' }))
  await vi.waitFor(() => expect(calls.at(-1)?.path).toMatch(/state=past&project=painel&from=/))
})

test("another member's session says whose it is, and the time it really ran", async () => {
  fakeApi()
    .on('GET', '/v1/me', () => ({ body: ME }))
    .on('GET', '/v1/sessions', () => ({
      body: {
        items: [
          ended({ id: 'x', owner: 'bia', end_reason: 'user', ended_at: '2026-12-02T14:25:00Z', usage: { max_memory_mb: 300, avg_cpus: 0.2 } }),
        ],
      },
    }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <HistoryPage />
    </WithShell>,
  )
  const table = await screen.findByRole('table', { name: 'Histórico' })
  const [, row] = within(table).getAllByRole('row')
  expect(row).toHaveTextContent('bia')
  expect(row).toHaveTextContent('bia encerrou')
  expect(row).toHaveTextContent('20 min de 3 h')
  expect(row).toHaveTextContent('300 MB')
  expect(screen.getByText(/de sessão no período/)).toHaveTextContent('20 min')
})
