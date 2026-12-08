import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { HistoryEntry } from '@/services/admin'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import HistoryPage from './HistoryPage'

const BASE = { ide: null, project: null, service: null, gpus: null, cpus: null, memory_mb: null, end_reason: null, items_total: null, items_done: null }
const ENTRIES: HistoryEntry[] = [
  { ...BASE, id: 's1', at: '2026-12-02T19:20:00Z', kind: 'person', who: 'ana', what: 'session', ide: 'jupyter', project: 'Painel', cpus: 2, memory_mb: 4914, duration: 'PT45M', state: 'ended', end_reason: 'user' },
  { ...BASE, id: 'v1', at: '2026-12-02T10:00:00Z', kind: 'service', who: 'trem.API', what: 'service_session', service: 'trem-ia', gpus: 1, cpus: 4, duration: 'PT30M', state: 'ended', end_reason: 'idle' },
  { ...BASE, id: 'b1', at: '2026-12-02T03:00:00Z', kind: 'service', who: 'linkedinho', what: 'llm_batch', duration: null, state: 'running', items_total: 1240, items_done: 300 },
  { ...BASE, id: 'r1', at: '2026-11-30T08:00:00Z', kind: 'service', who: 'trem.API', what: 'reservation', cpus: 4, memory_mb: 9828, duration: 'PT1H', state: 'active' },
]

test('people and services together, filtered by who asked; a running batch can be cancelled', async () => {
  const api = fakeApi()
    .on('GET', '/v1/admin/history', () => ({ body: ENTRIES }))
    .on('POST', '/v1/admin/llm/batches/b1/cancel', () => ({ status: 204 }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <HistoryPage />
    </WithShell>,
  )
  const table = await screen.findByRole('table', { name: 'Histórico de uso' })
  const [, session, service, batch, reservation] = within(table).getAllByRole('row')
  expect(service).toHaveTextContent('Sessão de serviço · trem-ia')
  expect(service).toHaveTextContent('1 GPU · 4 núcleos')
  expect(service).toHaveTextContent('ficou sem uso')
  expect(session).toHaveTextContent('JupyterLab · Painel')
  expect(session).toHaveTextContent('45 min')
  expect(session).toHaveTextContent('você encerrou')
  expect(batch).toHaveTextContent('Lote de IA · 300 de 1240 itens')
  expect(reservation).toHaveTextContent('Reserva · 4 núcleos')
  await userEvent.click(within(batch).getByRole('button', { name: 'Cancelar' }))
  await vi.waitFor(() => expect(api.calls.some((c) => c.path === '/v1/admin/llm/batches/b1/cancel')).toBe(true))

  await userEvent.click(screen.getByRole('button', { name: 'Serviços externos' }))
  await vi.waitFor(() => expect(api.calls.at(-1)?.path).toMatch(/kind=service/))
})
