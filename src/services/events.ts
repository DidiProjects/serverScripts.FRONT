import type { ShellContext } from '@/remote/shell'

/** One live stream per tab, GET /v1/events with fetch (docs/ARQUITETURA.md section 4): the token in
 * Authorization, never in the URL, so no EventSource. It reconnects with a growing wait and
 * Last-Event-ID (the API replays the last 5 minutes), asking the shell for a fresh token each time.
 * `healthy` turns false after 30 s without a connection, so screens fall back on polling. */

export interface LiveEvent {
  id: string | null
  type: string
  data: unknown
}

type Listener = (event: LiveEvent) => void

export const RETRY_MS = [1000, 2000, 5000, 10000, 30000]
export const UNHEALTHY_AFTER_MS = 30_000

/** Splits SSE text into events; returns them and what is left of an unfinished one. */
export function parse(buffer: string): { events: LiveEvent[]; rest: string } {
  const events: LiveEvent[] = []
  const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n')
  const rest = blocks.pop() ?? ''
  for (const block of blocks) {
    let id: string | null = null
    let type = 'message'
    const data: string[] = []
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'id') id = value
      else if (field === 'event') type = value
      else if (field === 'data') data.push(value)
    }
    if (data.length === 0) continue
    const text = data.join('\n')
    let parsed: unknown = text
    try {
      parsed = JSON.parse(text)
    } catch {
      // Not JSON: delivered as text.
    }
    events.push({ id, type, data: parsed })
  }
  return { events, rest }
}

export class EventStream {
  private listeners = new Set<Listener>()
  private healthListeners = new Set<(healthy: boolean) => void>()
  private lastId: string | null = null
  private controller: AbortController | null = null
  private attempt = 0
  private stopped = true
  private downSince: number | null = null
  private healthTimer: ReturnType<typeof setTimeout> | null = null
  healthy = true

  constructor(
    private readonly shell: ShellContext,
    private readonly wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    if (this.stopped) this.start()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stop()
    }
  }

  onHealth(listener: (healthy: boolean) => void): () => void {
    this.healthListeners.add(listener)
    return () => this.healthListeners.delete(listener)
  }

  private setHealthy(healthy: boolean) {
    if (this.healthy === healthy) return
    this.healthy = healthy
    for (const listener of this.healthListeners) listener(healthy)
  }

  private down() {
    if (this.downSince !== null) return
    this.downSince = Date.now()
    this.healthTimer = setTimeout(() => this.setHealthy(false), UNHEALTHY_AFTER_MS)
  }

  private up() {
    this.downSince = null
    if (this.healthTimer) clearTimeout(this.healthTimer)
    this.healthTimer = null
    this.setHealthy(true)
  }

  start() {
    this.stopped = false
    void this.loop()
  }

  stop() {
    this.stopped = true
    this.controller?.abort()
    if (this.healthTimer) clearTimeout(this.healthTimer)
  }

  private async loop() {
    while (!this.stopped) {
      try {
        await this.connect()
      } catch {
        // Dropped or refused: wait and try again below.
      }
      if (this.stopped) return
      this.down()
      const delay = RETRY_MS[Math.min(this.attempt, RETRY_MS.length - 1)]
      this.attempt += 1
      await this.wait(delay)
    }
  }

  private async connect() {
    this.controller = new AbortController()
    const headers: Record<string, string> = { Accept: 'text/event-stream' }
    const token = await this.shell.getAccessToken()
    if (token) headers.Authorization = `Bearer ${token}`
    if (this.lastId) headers['Last-Event-ID'] = this.lastId
    const response = await fetch(`${this.shell.apiBaseUrl.replace(/\/$/, '')}/v1/events`, {
      headers,
      signal: this.controller.signal,
    })
    if (!response.ok || !response.body) throw new Error(`events answered ${response.status}`)
    this.attempt = 0
    this.up()
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      const parsed = parse(buffer + value)
      buffer = parsed.rest
      for (const event of parsed.events) {
        if (event.id) this.lastId = event.id
        for (const listener of this.listeners) listener(event)
      }
    }
  }
}

const streams = new WeakMap<ShellContext, EventStream>()

/** The tab's one stream for this shell. */
export function streamFor(shell: ShellContext): EventStream {
  let stream = streams.get(shell)
  if (!stream) {
    stream = new EventStream(shell)
    streams.set(shell, stream)
  }
  return stream
}
