import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@/services/sessions'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi, problem } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { SessionActions } from './SessionActions'

function session(changes: Partial<Session> = {}): Session {
  return {
    id: 's1',
    project: { slug: 'painel', name: 'Painel' },
    owner: 'ana',
    ide: 'rstudio',
    cpus: 4,
    memory_mb: 9828,
    hours: 4,
    internet: false,
    mode: 'asap',
    state: 'ready',
    end_reason: null,
    queue: null,
    preparation: null,
    starts_at: null,
    ends_at: null,
    open_url: null,
    ...changes,
  }
}

function mount(s: Session, onChanged = () => {}) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <SessionActions session={s} onChanged={onChanged} />
    </WithShell>,
  )
}

test('one more hour for an open session', async () => {
  const onChanged = vi.fn()
  const calls = fakeApi().on('POST', '/v1/sessions/s1/extend', () => ({ body: session() })).calls
  mount(session(), onChanged)
  await userEvent.click(screen.getByRole('button', { name: 'Pedir mais 1 h' }))
  await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
  expect(calls[0].body).toEqual({ duration: 'PT1H' })
})

test('more time colliding with a reservation is said in words', async () => {
  fakeApi().on('POST', '/v1/sessions/s1/extend', () => problem('cannot_extend', 409, { reason: 'taken' }))
  mount(session())
  await userEvent.click(screen.getByRole('button', { name: 'Pedir mais 1 h' }))
  expect(await screen.findByText('Não dá para estender: o tempo depois desta sessão já está reservado.')).toBeInTheDocument()
})

test('a queued session asks for fewer cores and keeps its place', async () => {
  const calls = fakeApi().on('POST', '/v1/sessions/s1/resize', () => ({ body: session({ state: 'queued', cpus: 2 }) })).calls
  mount(session({ state: 'queued' }))
  expect(screen.queryByRole('button', { name: 'Pedir mais 1 h' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Pedir tamanho menor' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: '2 núcleos' }))
  await vi.waitFor(() => expect(calls[0]?.body).toEqual({ cpus: 2 }))
})

test('nothing to offer for a one-core queued session or other states', () => {
  mount(session({ state: 'queued', cpus: 1 }))
  expect(screen.queryByRole('button')).toBeNull()
})
