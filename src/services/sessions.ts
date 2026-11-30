import type { Api } from './api'

export type Ide = 'rstudio' | 'jupyter' | 'vscode'

export interface Session {
  id: string
  project: { slug: string; name: string }
  owner: string
  ide: Ide
  cpus: number
  memory_mb: number
  hours: number
  internet: boolean
  mode: 'asap' | 'scheduled'
  state: 'scheduled' | 'preparing' | 'queued' | 'starting' | 'ready' | 'ending' | 'ended' | 'cancelled'
  end_reason: string | null
  queue: { expected_start: string | null; reason?: string | null } | null
  preparation: {
    state: 'running' | 'done' | 'partial' | 'failed'
    total?: number | null
    installed?: number | null
    failed: { runtime: string; package: string; reason: string }[]
  } | null
  starts_at: string | null
  ends_at: string | null
  open_url: string | null
  idle?: { minutes: number; warn_at: number; end_at: number } | null
  usage?: { max_memory_mb: number; avg_cpus: number } | null
  oversized?: boolean | null
}

export const sessionsApi = (api: Api) => ({
  list: (state: 'active' | 'past') => api.get<{ items: Session[] }>(`/v1/sessions?state=${state}`),
  end: (id: string) => api.post<Session>(`/v1/sessions/${id}/end`),
  extend: (id: string, hours: number) => api.post<Session>(`/v1/sessions/${id}/extend`, { hours }),
  resize: (id: string, cpus: number) => api.post<Session>(`/v1/sessions/${id}/resize`, { cpus }),
})

export const IDE_NAMES: Record<Ide, string> = { rstudio: 'RStudio', jupyter: 'JupyterLab', vscode: 'VS Code' }
