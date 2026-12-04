import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@/services/sessions'
import { fakeShell } from '@/standalone/FakeShell'
import { fakeApi } from '@/test/fakeApi'
import { WithShell } from '@/test/fakeShell'
import { SessionCard } from './SessionCard'
import SessionsPage from './SessionsPage'

const NOW = Date.parse('2026-12-01T15:00:00Z')

function session(changes: Partial<Session> = {}): Session {
  return {
    id: 's1',
    project: { slug: 'painel', name: 'Painel' },
    owner: 'ana',
    ide: 'rstudio',
    cpus: 4,
    memory_mb: 4 * 2457,
    hours: 4,
    internet: false,
    mode: 'asap',
    state: 'ready',
    end_reason: null,
    queue: null,
    preparation: null,
    starts_at: new Date(NOW - 2 * 3600e3).toISOString(),
    ends_at: new Date(NOW + 2 * 3600e3 - 30 * 60e3).toISOString(),
    open_url: 'https://exec.test/user/ana/painel/',
    idle: null,
    ...changes,
  }
}

function card(s: Session, onChanged = () => {}) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <SessionCard session={s} now={NOW} onChanged={onChanged} />
    </WithShell>,
  )
  return screen.getByLabelText('Sessão em Painel')
}

test('preparing shows the packages installed so far', () => {
  const c = card(session({ state: 'preparing', open_url: null, preparation: { state: 'running', total: 23, installed: 12, failed: [] } }))
  expect(c).toHaveTextContent('Preparando pacotes: 12 de 23')
  expect(within(c).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
})

test('queued shows the estimate and the reason in words, with Desistir', () => {
  const c = card(
    session({ state: 'queued', open_url: null, queue: { expected_start: '2026-12-01T17:00:00Z', reason: 'reservation' } }),
  )
  expect(c).toHaveTextContent('Na fila: previsão de começar hoje por volta de')
  expect(c).toHaveTextContent('(o servidor está reservado)')
  expect(within(c).getByRole('button', { name: 'Desistir' })).toBeInTheDocument()
})

test('scheduled says when, guaranteed', () => {
  const c = card(session({ state: 'scheduled', open_url: null, queue: { expected_start: '2026-12-02T11:00:00Z' } }))
  expect(c).toHaveTextContent(/Começa amanhã às .*, garantido\./)
})

test('starting says so, with a progress bar', () => {
  const c = card(session({ state: 'starting', open_url: null }))
  expect(c).toHaveTextContent('Iniciando o RStudio…')
  expect(within(c).getByRole('progressbar', { name: 'Iniciando o RStudio' })).toBeInTheDocument()
})

test('ready: time left, open the IDE in a new tab, and a confirmed end', async () => {
  const onChanged = vi.fn()
  const api = fakeApi().on('POST', '/v1/sessions/s1/end', () => ({ body: session({ state: 'ending' }) }))
  const c = card(session(), onChanged)
  expect(c).toHaveTextContent('Termina em 1 h 30 min')
  expect(c).toHaveTextContent('Continua ligada com a aba fechada.')
  const back = within(c).getByRole('link', { name: 'Abrir o RStudio' })
  expect(back).toHaveAttribute('href', 'https://exec.test/user/ana/painel/')
  expect(back).toHaveAttribute('target', '_blank')
  await userEvent.click(within(c).getByRole('button', { name: 'Encerrar' }))
  expect(c).toHaveTextContent('Encerrar agora? O que não foi salvo se perde.')
  await userEvent.click(within(c).getByRole('button', { name: 'Encerrar' }))
  await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
  expect(api.calls.some((call) => call.method === 'POST' && call.path === '/v1/sessions/s1/end')).toBe(true)
})

test('ready but idle: when it will end if it stays so', () => {
  const c = card(session({ idle: { minutes: 22, warn_at: 20, end_at: 30 } }))
  expect(c).toHaveTextContent('Sem uso há 22 min. Será encerrada às')
})

test('packages that failed are named', () => {
  const c = card(
    session({
      preparation: {
        state: 'partial',
        failed: [
          { runtime: 'r', package: 'sf', reason: 'x' },
          { runtime: 'r', package: 'terra', reason: 'x' },
        ],
      },
    }),
  )
  expect(c).toHaveTextContent('2 pacotes não foram instalados: sf, terra.')
})

test("another member's session is shown without the owner's actions", () => {
  const c = card(session({ owner: 'bia' }))
  expect(c).toHaveTextContent('de bia')
  expect(within(c).queryByRole('button')).toBeNull()
  expect(within(c).queryByRole('link')).toBeNull()
})

const IDES = [
  { id: 'jupyter', name: 'JupyterLab', available: true },
  { id: 'rstudio', name: 'RStudio', available: true },
  { id: 'vscode', name: 'VS Code', available: true },
  { id: 'terminal', name: 'Terminal', available: true },
]

test('the page: open sessions as cards, then one card per IDE; one without its image is coming', async () => {
  fakeApi()
    .on('GET', '/v1/sessions', () => ({ body: { items: [session()] } }))
    .on('GET', '/v1/ides', () => ({ body: IDES.map((i) => (i.id === 'vscode' ? { ...i, available: false } : i)) }))
    .on('GET', '/v1/events', () => ({ status: 503, body: {} }))
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <SessionsPage />
    </WithShell>,
  )
  expect(await screen.findByLabelText('Sessão em Painel')).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Iniciar' })).toHaveAttribute('aria-selected', 'true')
  const rstudio = await screen.findByLabelText('RStudio')
  expect(within(rstudio).getByRole('link', { name: 'Iniciar' })).toHaveAttribute('href', '/nova?ide=rstudio')
  const terminal = screen.getByLabelText('Terminal')
  expect(within(terminal).getByRole('link', { name: 'Iniciar' })).toHaveAttribute('href', '/nova?ide=terminal')
  const vscode = screen.getByLabelText('VS Code')
  expect(within(vscode).getByRole('button', { name: 'Em breve' })).toBeDisabled()
})

test('the notice of a session just asked for goes away once it is ready', async () => {
  let state: Session['state'] = 'starting'
  fakeApi()
    .on('GET', '/v1/sessions', (call) =>
      call.path.endsWith('state=active')
        ? { body: { items: [session({ state, open_url: state === 'ready' ? 'https://exec.test/user/ana/painel/' : null })] } }
        : { body: { items: [] } },
    )
    .on('GET', '/v1/events', () => ({ status: 503, body: {} }))
  const { unmount } = render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} state={{ created: 's1' }}>
      <SessionsPage />
    </WithShell>,
  )
  expect(await screen.findByText(/Sessão pedida\. O botão para abrir aparece/)).toBeInTheDocument()
  unmount()

  state = 'ready'
  const { unmount: unmount2 } = render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} state={{ created: 's1' }}>
      <SessionsPage />
    </WithShell>,
  )
  expect(await screen.findByRole('link', { name: 'Abrir o RStudio' })).toBeInTheDocument()
  expect(screen.queryByText(/Sessão pedida/)).not.toBeInTheDocument()
  unmount2()

  // Nor does it come back while the session is being ended.
  state = 'ending'
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })} state={{ created: 's1' }}>
      <SessionsPage />
    </WithShell>,
  )
  expect(await screen.findByLabelText('Sessão em Painel')).toBeInTheDocument()
  expect(screen.queryByText(/Sessão pedida/)).not.toBeInTheDocument()
})

test('the card says whether the session reaches the internet', () => {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <SessionCard session={session({ internet: true })} now={Date.now()} onChanged={() => {}} actions={null} />
      <SessionCard session={session({ id: 's2', internet: false })} now={Date.now()} onChanged={() => {}} actions={null} />
    </WithShell>,
  )
  expect(screen.getByText('Com internet')).toBeInTheDocument()
  expect(screen.getByText('Sem internet')).toBeInTheDocument()
})
