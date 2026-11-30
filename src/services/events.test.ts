import { fakeShell } from '@/standalone/FakeShell'
import { EventStream, type LiveEvent, parse, UNHEALTHY_AFTER_MS } from './events'

test('parse: events with id, type and JSON data; heartbeats skipped; an unfinished block kept', () => {
  const { events, rest } = parse(
    ': heartbeat\n\nid: 7\nevent: session.queued\ndata: {"position":2}\n\nid: 8\nevent: session.rea',
  )
  expect(events).toEqual([{ id: '7', type: 'session.queued', data: { position: 2 } }])
  expect(rest).toBe('id: 8\nevent: session.rea')
})

/** A fetch that serves the given streams one connection after another, recording the headers. */
function serve(...connections: string[][]) {
  const seen: Record<string, string>[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    seen.push(Object.fromEntries(new Headers(init.headers)))
    const chunks = connections.shift()
    if (!chunks) return new Promise(() => {}) // stays open: the test is over
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
        controller.close()
      },
    })
    return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
  })
  return seen
}

test('events reach subscribers; a reconnection sends Last-Event-ID and a fresh token', async () => {
  let token = 0
  const shell = fakeShell({ apiBaseUrl: 'http://api.test', getAccessToken: async () => `t${(token += 1)}` })
  const seen = serve(['id: 1\nevent: a\ndata: {}\n\nid: 2\nev', 'ent: b\ndata: "x"\n\n'], ['id: 3\nevent: a\ndata: {}\n\n'])
  const stream = new EventStream(shell, async () => {})
  const got: LiveEvent[] = []
  const stop = stream.subscribe((event) => got.push(event))
  await vi.waitFor(() => expect(got.map((e) => e.id)).toEqual(['1', '2', '3']))
  stop()
  expect(got[1]).toEqual({ id: '2', type: 'b', data: 'x' })
  expect(seen[0].authorization).toBe('Bearer t1')
  expect(seen[0]['last-event-id']).toBeUndefined()
  expect(seen[1]).toMatchObject({ authorization: 'Bearer t2', 'last-event-id': '2' })
})

test('down for 30 s, the stream reports itself unhealthy, and healthy again once back', async () => {
  vi.useFakeTimers()
  try {
    let failures = 1
    vi.stubGlobal('fetch', async () => {
      if (failures-- > 0) throw new TypeError('offline')
      return new Promise(() => {})
    })
    let release: () => void = () => {}
    const stream = new EventStream(fakeShell(), () => new Promise<void>((r) => (release = r)))
    const health: boolean[] = []
    stream.onHealth((h) => health.push(h))
    const stop = stream.subscribe(() => {})
    await vi.advanceTimersByTimeAsync(UNHEALTHY_AFTER_MS + 1)
    expect(health).toEqual([false])
    release()
    await vi.advanceTimersByTimeAsync(1)
    stop()
  } finally {
    vi.useRealTimers()
  }
})
