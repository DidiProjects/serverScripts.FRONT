import { act, render, screen } from '@testing-library/react'
import type { LiveEvent } from '@/services/events'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import HistoryPage from './HistoryPage'
import QueuePage from './QueuePage'
import ReservationsPage from './ReservationsPage'
import ServerPage from './ServerPage'

// The stream itself is the test: the screens subscribe through useLive.
const listeners = new Set<(event: LiveEvent) => void>()
vi.mock('@/services/events', () => ({
  streamFor: () => ({
    subscribe: (listener: (event: LiveEvent) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    onHealth: () => () => undefined,
  }),
}))

function changed() {
  act(() => {
    for (const listener of listeners) listener({ id: '9', type: 'admin.queue_changed', data: { what: 'service_sessions' } })
  })
}

const EMPTY_QUEUE = { sessions: [], services: [], reservations: [] }
const SERVER = {
  paused: false,
  cpus_total: 16,
  cpus_used: 0,
  by_class: [],
  reservations_today: [],
  sessions_by_state: {},
  services_by_state: {},
}

test.each([
  ['Servidor', '/v1/admin/server', <ServerPage key="s" />],
  ['Fila completa', '/v1/admin/queue', <QueuePage key="q" />],
  ['Reservas', '/v1/admin/queue', <ReservationsPage key="r" />],
  ['Histórico de uso', '/v1/admin/history', <HistoryPage key="h" />],
])('%s reloads when the admin is told the queue changed', async (title, path, page) => {
  const api = fakeApi()
    .on('GET', '/v1/admin/server', () => ({ body: SERVER }))
    .on('GET', '/v1/admin/queue', () => ({ body: EMPTY_QUEUE }))
    .on('GET', '/v1/admin/history', () => ({ body: [] }))
    .on('GET', '/v1/admin/settings', () => ({ body: { settings: {} } }))
  render(<WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>{page}</WithShell>)
  expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  const asked = () => api.calls.filter((c) => c.path.startsWith(path)).length
  const before = asked()
  changed()
  await vi.waitFor(() => expect(asked()).toBe(before + 1))
})
