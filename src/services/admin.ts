import type { Api } from './api'

/** /v1/admin/* (serverScripts.API docs/API.md section 8): metadata only, never a file's name. The
 * admin screens import this, never services/projects' file calls. */

export interface Hold {
  start: string
  end: string
  cpus: number
}

export interface Server {
  paused: boolean
  cpus_total: number
  cpus_used: number
  by_class: { job_class: string; cpus: number; jobs: number }[]
  reservations_today: Hold[]
  sessions_by_state: Record<string, number>
}

export interface QueueEntry {
  session_id: string
  person: string
  project: string
  job_class: string | null
  ide: string
  cpus: number
  memory_mb: number
  state: string
  mode: string
  expected_start: string | null
  ends_at: string | null
  slurm_job_id: number | null
}

export interface AdminQueue {
  sessions: QueueEntry[]
  reservations: Hold[]
}

export const JOB_CLASSES = ['alta', 'normal', 'fundo'] as const

export const adminApi = (api: Api) => ({
  server: () => api.get<Server>('/v1/admin/server'),
  pause: () => api.post('/v1/admin/server/pause'),
  resume: () => api.post('/v1/admin/server/resume'),
  queue: () => api.get<AdminQueue>('/v1/admin/queue'),
  endSession: (id: string) => api.post(`/v1/admin/sessions/${id}/end`),
  extendSession: (id: string, hours: number) => api.post(`/v1/admin/sessions/${id}/extend`, { hours }),
  setClass: (jobId: number, jobClass: string) => api.post(`/v1/admin/jobs/${jobId}/class`, { job_class: jobClass }),
})
