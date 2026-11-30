import type { Api } from './api'
import type { Ide, Session } from './sessions'

export type Runtime = 'r' | 'python' | 'node'

export interface Limits {
  cpus: [number, number]
  memory_mb_per_cpu: number
  hours: [number, number]
  concurrent_sessions: number
  weekly_scheduled_hours: number
}

export interface Availability {
  asap: { expected_start: string | null; reason: 'free' | 'reservation' | 'busy' | 'locked' }
  windows: { start: string; end: string }[]
  slot_minutes: number
}

export interface SessionRequest {
  project: string
  ide: Ide
  cpus: number
  hours: number
  mode: 'asap' | 'scheduled'
  start?: string
  packages?: Partial<Record<Runtime, string[]>>
}

/** The runtimes whose packages each IDE prepares. */
export const RUNTIMES: Record<Ide, Runtime[]> = {
  rstudio: ['r'],
  jupyter: ['python'],
  vscode: ['python', 'node'],
}

export const newSessionApi = (api: Api) => ({
  limits: () => api.get<{ limits: Limits }>('/v1/me').then((me) => me.limits),
  packages: (slug: string) => api.get<Record<Runtime, string[]>>(`/v1/projects/${encodeURIComponent(slug)}/packages`),
  availability: (slug: string, cpus: number, hours: number, from?: string, days = 7) =>
    api.get<Availability>(
      `/v1/sessions/availability?project=${encodeURIComponent(slug)}&cpus=${cpus}&hours=${hours}&days=${days}` +
        (from ? `&from=${encodeURIComponent(from)}` : ''),
    ),
  request: (body: SessionRequest) => api.post<Session>('/v1/sessions', body),
})

/** Every possible start in the free periods, in slot steps (a window's end is exclusive). */
export function starts(availability: Availability): string[] {
  const step = availability.slot_minutes * 60_000
  const result: string[] = []
  for (const window of availability.windows) {
    for (let at = Date.parse(window.start); at < Date.parse(window.end); at += step) {
      result.push(new Date(at).toISOString())
    }
  }
  return result
}
