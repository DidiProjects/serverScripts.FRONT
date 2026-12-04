import { vi } from 'vitest'

/** The serverScripts.API in tests: routes answered by handlers, and every call recorded with its
 * method, path, Authorization and body. Anything not routed answers 404 not_found. */

export interface Call {
  method: string
  path: string
  authorization: string | null
  body: unknown
}

type Answer = { status?: number; body?: unknown }
type Handler = (call: Call) => Answer | Promise<Answer>

export function problem(code: string, status: number, extra: Record<string, unknown> = {}) {
  return { status, body: { type: `https://scripts/errors/${code}`, title: code, status, code, request_id: 'r1', ...extra } }
}

export function fakeApi(base = 'http://api.test') {
  const routes = new Map<string, Handler>()
  const calls: Call[] = []

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    const headers = new Headers(init.headers)
    const call: Call = {
      method,
      path: url.pathname + url.search,
      authorization: headers.get('Authorization'),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    const handler = routes.get(`${method} ${url.pathname}`)
    const answer = handler ? await handler(call) : problem('not_found', 404)
    const status = answer.status ?? 200
    return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), {
      status,
      headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
    })
  })

  return {
    base,
    calls,
    on(method: string, path: string, handler: Handler) {
      routes.set(`${method} ${path}`, handler)
      return this
    },
  }
}
