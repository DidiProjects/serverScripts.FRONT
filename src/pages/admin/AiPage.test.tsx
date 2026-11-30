import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import AiPage from './AiPage'

const BATCH = {
  id: 'b1',
  service: 'linkedinho',
  state: 'preempted',
  items_total: 40,
  items_done: 12,
  max_ai_minutes: 60,
  ai_seconds_used: 900,
  preemptions: 2,
  created_at: '2026-12-01T10:00:00Z',
  finished_at: null,
}

test('batches with progress, AI time and interruptions; an open one is cancelled after asking', async () => {
  const { calls } = fakeApi()
    .on('GET', '/v1/admin/llm/batches', () => ({ body: [BATCH, { ...BATCH, id: 'b2', state: 'done', items_done: 40 }] }))
    .on('POST', '/v1/admin/llm/batches/b1/cancel', () => ({ status: 204 }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <AiPage />
    </WithShell>,
  )
  const table = await screen.findByRole('table', { name: 'Lotes' })
  const [, open, done] = within(table).getAllByRole('row')
  expect(open).toHaveTextContent('interrompido (volta sozinho)')
  expect(open).toHaveTextContent('12 de 40')
  expect(open).toHaveTextContent('15 min de 60 min')
  expect(within(done).queryByRole('button')).toBeNull()
  await userEvent.click(within(open).getByRole('button', { name: 'Cancelar' }))
  await userEvent.click(within(open).getByRole('button', { name: 'Cancelar lote' }))
  await vi.waitFor(() => expect(calls.some((c) => c.path === '/v1/admin/llm/batches/b1/cancel')).toBe(true))
})
