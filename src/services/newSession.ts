import type { Api } from './api'
import type { Ide, Session } from './sessions'

export type Runtime = 'r' | 'python' | 'node'

export interface Limits {
  cpus: [number, number]
  cpus_default: number
  /** From the session node in Slurm; null while the queue does not answer. */
  memory_mb_per_cpu: number | null
  hours: [number, number]
  /** The same limits as ISO 8601 durations (PT1H, PT12H), which the hh:mm field uses. */
  duration: [string, string]
  duration_default: string
  concurrent_sessions: number
  weekly_scheduled_hours: number
  /** Projects a person may be in (admin setting project.max_per_person). */
  projects: number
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
  /** ISO 8601, in steps of 15 minutes (PT3H30M). */
  duration: string
  mode: 'asap' | 'scheduled'
  /** RFC 3339 with its offset (2026-12-04T09:00:00-03:00). */
  start?: string
  packages?: Partial<Record<Runtime, string[]>>
  /** Only where the admin allows the project internet; off unless the person turns it on. */
  internet?: boolean
}

/** The runtimes whose packages each IDE prepares. */
export const RUNTIMES: Record<Ide, Runtime[]> = {
  rstudio: ['r'],
  jupyter: ['python'],
  vscode: ['python', 'node'],
  terminal: ['r', 'python'],
}

export const newSessionApi = (api: Api) => ({
  limits: () => api.get<{ limits: Limits }>('/v1/me').then((me) => me.limits),
  packages: (slug: string) => api.get<Record<Runtime, string[]>>(`/v1/projects/${encodeURIComponent(slug)}/packages`),
  availability: (slug: string, cpus: number, duration: string, from?: string, days = 7) =>
    api.get<Availability>(
      `/v1/sessions/availability?project=${encodeURIComponent(slug)}&cpus=${cpus}&duration=${duration}&days=${days}` +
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
