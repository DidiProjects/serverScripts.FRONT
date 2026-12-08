import { useMemo } from 'react'
import { errorText } from '@/i18n/messages'
import { type ShellContext, useShell } from '@/remote/shell'

/** An API answer that is not 2xx, from its problem+json: the code the screens translate, the
 * fields that were wrong (never their values) and what else the API said (locked_by, until...). */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly fields: Record<string, string>
  readonly extra: Record<string, unknown>
  readonly requestId?: string

  constructor(code: string, status: number, extra: Record<string, unknown> = {}) {
    super(errorText(code))
    this.name = 'ApiError'
    this.code = code
    this.status = status
    const { fields, request_id: requestId, ...rest } = extra
    this.fields = (fields as Record<string, string>) ?? {}
    this.requestId = typeof requestId === 'string' ? requestId : undefined
    this.extra = rest
  }
}

const PROBLEM_KEYS = new Set(['type', 'title', 'status', 'code', 'detail'])

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null
  const code = typeof body?.code === 'string' ? body.code : response.status === 401 ? 'unauthorized' : 'internal_error'
  const extra = Object.fromEntries(Object.entries(body ?? {}).filter(([key]) => !PROBLEM_KEYS.has(key)))
  return new ApiError(code, response.status, extra)
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
}

/** One call to the serverScripts.API, with the shell's token in Authorization (never in the URL,
 * never kept here: the shell refreshes it). */
export async function request<T>(shell: ShellContext, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await shell.getAccessToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(`${shell.apiBaseUrl.replace(/\/$/, '')}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError('network', 0)
  }
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export interface Api {
  get<T>(path: string): Promise<T>
  post<T>(path: string, body?: unknown): Promise<T>
  put<T>(path: string, body?: unknown): Promise<T>
  patch<T>(path: string, body?: unknown): Promise<T>
  del<T>(path: string, body?: unknown): Promise<T>
}

export function apiFor(shell: ShellContext): Api {
  return {
    get: (path) => request(shell, path),
    post: (path, body) => request(shell, path, { method: 'POST', body }),
    put: (path, body) => request(shell, path, { method: 'PUT', body }),
    patch: (path, body) => request(shell, path, { method: 'PATCH', body }),
    del: (path, body) => request(shell, path, { method: 'DELETE', body }),
  }
}

/** The API bound to the shell the remote was mounted with. */
export function useApi(): Api {
  const shell = useShell()
  return useMemo(() => apiFor(shell), [shell])
}
