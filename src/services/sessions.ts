import type { Api } from './api'

export type Ide = 'rstudio' | 'jupyter' | 'vscode' | 'terminal'

export interface Session {
  id: string
  project: { slug: string; name: string }
  owner: string
  ide: Ide
  cpus: number
  memory_mb: number
  hours: number
  /** The same as `hours`, in ISO 8601 (PT3H30M). */
  duration?: string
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
  /** When it is due to end; `ended_at` is when it did (earlier, when ended or idle). */
  ends_at: string | null
  ended_at?: string | null
  open_url: string | null
  idle?: { minutes: number; warn_at: number; end_at: number } | null
  usage?: { max_memory_mb: number; avg_cpus: number } | null
  oversized?: boolean | null
}

export interface IdeOption {
  id: Ide
  name: string
  available: boolean
}

export interface HistoryFilter {
  project?: string
  /** RFC 3339 with its offset. */
  from?: string
}

export const sessionsApi = (api: Api) => ({
  list: (state: 'active' | 'past', filter: HistoryFilter = {}) => {
    const query = new URLSearchParams({ state })
    if (filter.project) query.set('project', filter.project)
    if (filter.from) query.set('from', filter.from)
    return api.get<{ items: Session[] }>(`/v1/sessions?${query.toString()}`)
  },
  ides: () => api.get<IdeOption[]>('/v1/ides'),
  end: (id: string) => api.post<Session>(`/v1/sessions/${id}/end`),
  extend: (id: string, duration: string) => api.post<Session>(`/v1/sessions/${id}/extend`, { duration }),
  resize: (id: string, cpus: number) => api.post<Session>(`/v1/sessions/${id}/resize`, { cpus }),
})

export const IDE_NAMES: Record<Ide, string> = {
  rstudio: 'RStudio',
  jupyter: 'JupyterLab',
  vscode: 'VS Code',
  terminal: 'Terminal',
}
