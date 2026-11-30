import { fakeApi, problem } from '@/test/fakeApi'
import { fakeShell } from '@/standalone/FakeShell'
import { apiFor, ApiError } from './api'

const shell = fakeShell({ apiBaseUrl: 'http://api.test/', getAccessToken: async () => 'token-1' })

test('every call carries the shell token in Authorization, never in the URL', async () => {
  const api = fakeApi().on('GET', '/v1/me', () => ({ body: { username: 'ana' } }))
  expect(await apiFor(shell).get('/v1/me')).toEqual({ username: 'ana' })
  expect(api.calls).toEqual([{ method: 'GET', path: '/v1/me', authorization: 'Bearer token-1', body: undefined }])
})

test('without a token there is no Authorization, and a 401 reads as an expired session', async () => {
  const api = fakeApi().on('GET', '/v1/me', () => problem('unauthorized', 401))
  const error = (await apiFor(fakeShell({ apiBaseUrl: 'http://api.test' })).get('/v1/me').catch((e) => e)) as ApiError
  expect(api.calls[0].authorization).toBeNull()
  expect(error).toBeInstanceOf(ApiError)
  expect([error.code, error.status, error.message]).toEqual(['unauthorized', 401, 'Sua sessão expirou. Entre de novo.'])
})

test('a problem+json error is translated by its code and keeps what else the API said', async () => {
  fakeApi().on('POST', '/v1/sessions', () =>
    problem('project_locked', 409, { locked_by: 'Bia', until: '2026-12-01T18:00:00Z' }),
  )
  const error = (await apiFor(shell).post('/v1/sessions', { project: 'painel' }).catch((e) => e)) as ApiError
  expect(error.message).toBe('Outra sessão está aberta ou marcada neste projeto nesse período.')
  expect(error.extra).toEqual({ locked_by: 'Bia', until: '2026-12-01T18:00:00Z' })
  expect(error.requestId).toBe('r1')
})

test('fields name what was wrong; unknown codes and a network failure have their own text', async () => {
  fakeApi()
    .on('PUT', '/v1/admin/settings', () => problem('invalid_request', 422, { fields: { 'idle.warn_minutes': 'invalid' } }))
    .on('GET', '/v1/strange', () => problem('brand_new_code', 418))
  const invalid = (await apiFor(shell).put('/v1/admin/settings', {}).catch((e) => e)) as ApiError
  expect(invalid.fields).toEqual({ 'idle.warn_minutes': 'invalid' })
  const unknown = (await apiFor(shell).get('/v1/strange').catch((e) => e)) as ApiError
  expect(unknown.message).toBe('Algo deu errado. Tente de novo.')

  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')))
  const offline = (await apiFor(shell).get('/v1/me').catch((e) => e)) as ApiError
  expect([offline.code, offline.status]).toEqual(['network', 0])
})
