import { bytes } from '@/i18n/format'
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
  services_by_state: Record<string, number>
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

/** A service session not ended: the service that asked and the option it got. */
export interface ServiceQueueEntry {
  id: string
  client: string
  service: string
  state: 'queued' | 'starting' | 'running'
  gpus: number
  cpus: number
  minutes: number
  expected_start: string | null
  started_at: string | null
  ends_at: string | null
  slurm_job_id: number | null
}

export interface AdminQueue {
  sessions: QueueEntry[]
  services: ServiceQueueEntry[]
  reservations: Hold[]
}

export const JOB_CLASSES = ['alta', 'normal', 'fundo'] as const

export interface HistoryEntry {
  id: string
  at: string
  kind: 'person' | 'service'
  who: string
  what: 'session' | 'service_session' | 'llm_batch' | 'reservation'
  ide: string | null
  service: string | null
  gpus: number | null
  project: string | null
  cpus: number | null
  memory_mb: number | null
  /** ISO 8601. */
  duration: string | null
  state: string
  end_reason: string | null
  items_total: number | null
  items_done: number | null
}

export type HistoryKind = 'all' | 'person' | 'service'

export const adminApi = (api: Api) => ({
  history: (kind: HistoryKind, from?: string) =>
    api.get<HistoryEntry[]>(`/v1/admin/history?kind=${kind}${from ? `&from=${encodeURIComponent(from)}` : ''}`),
  server: () => api.get<Server>('/v1/admin/server'),
  pause: () => api.post('/v1/admin/server/pause'),
  resume: () => api.post('/v1/admin/server/resume'),
  queue: () => api.get<AdminQueue>('/v1/admin/queue'),
  endSession: (id: string) => api.post(`/v1/admin/sessions/${id}/end`),
  endServiceSession: (id: string) => api.post(`/v1/admin/service-sessions/${id}/end`),
  extendSession: (id: string, duration: string) => api.post(`/v1/admin/sessions/${id}/extend`, { duration }),
  setClass: (jobId: number, jobClass: string) => api.post(`/v1/admin/jobs/${jobId}/class`, { job_class: jobClass }),
  settings: () => api.get<SettingsView>('/v1/admin/settings'),
  changeSettings: (changes: Partial<Settings>) => api.put<SettingsView>('/v1/admin/settings', changes),
  classes: () => api.get<ClassLimit[]>('/v1/admin/classes'),
  changeClasses: (limits: Record<string, number | null>) => api.put<ClassLimit[]>('/v1/admin/classes', { limits }),
  projects: () => api.get<AdminProject[]>('/v1/admin/projects'),
  changeProject: (slug: string, changes: ProjectChange) =>
    api.put<AdminProject>(`/v1/admin/projects/${encodeURIComponent(slug)}`, changes),
  closeProject: (slug: string) =>
    api.del<{ slug: string; state: string }>(`/v1/admin/projects/${encodeURIComponent(slug)}`, { confirm: slug }),
  removeMember: (slug: string, username: string) =>
    api.del(`/v1/admin/projects/${encodeURIComponent(slug)}/members/${encodeURIComponent(username)}`),
  clients: () => api.get<Client[]>('/v1/admin/clients'),
  registerClient: (body: ClientCreate) => api.post<Client & { callback_secret: string }>('/v1/admin/clients', body),
  changeClient: (id: string, changes: Partial<ClientCreate> & { state?: 'active' | 'suspended' }) =>
    api.put<Client>(`/v1/admin/clients/${id}`, changes),
  serviceOptions: (clientId: string) => api.get<ServiceOption[]>(`/v1/admin/clients/${clientId}/service-images`),
  addServiceOption: (clientId: string, body: ServiceOptionCreate) =>
    api.post<ServiceOption>(`/v1/admin/clients/${clientId}/service-images`, body),
  changeServiceOption: (id: string, changes: ServiceOptionChange) =>
    api.patch<ServiceOption>(`/v1/admin/service-images/${id}`, changes),
  orderServiceOptions: (clientId: string, service: string, ids: string[]) =>
    api.put(`/v1/admin/clients/${clientId}/services/${encodeURIComponent(service)}/order`, { ids }),
  retireServiceOption: (id: string) => api.del(`/v1/admin/service-images/${id}`),
  audit: (filters: { action?: string; project?: string; before?: number }) =>
    api.get<AuditRecord[]>(`/v1/admin/audit${query({ ...filters, limit: 100 })}`),
  egress: (filters: { decision?: string; before?: number }) =>
    api.get<EgressRecord[]>(`/v1/admin/egress/events${query({ ...filters, limit: 100 })}`),
  batches: () => api.get<AdminBatch[]>('/v1/admin/llm/batches'),
  cancelBatch: (id: string) => api.post(`/v1/admin/llm/batches/${id}/cancel`),
  images: () => api.get<{ ide: string; image: string }[]>('/v1/admin/images'),
  packageDefaults: () => api.get<Record<'r' | 'python' | 'node', string[]>>('/v1/package-defaults'),
  setPackageDefaults: (runtime: 'r' | 'python' | 'node', packages: string[]) =>
    api.put<Record<'r' | 'python' | 'node', string[]>>(`/v1/admin/package-defaults/${runtime}`, { packages }),
})

/** Live event `project.usage_changed`: what XFS counts for a project now (bytes only). */
export interface UsageChanged {
  project: string
  used: number
  quota: number
}

export interface AdminProject {
  slug: string
  name: string
  kind: string
  members: number
  /** Who is in it (never what they hold). */
  people: { username: string; display_name: string | null }[]
  used_bytes: number
  quota_bytes: number
  project_class: string
  class_until: string | null
  internet_access: boolean
  last_used_at: string
  expires_at: string
  storage_ready: boolean
}

export interface ProjectChange {
  quota_bytes?: number
  project_class?: 'alta' | 'normal'
  class_until?: string
  expires_at?: string
  internet_access?: boolean
}

export interface ClassLimit {
  job_class: string
  priority: number
  max_cpus: number | null
}

export interface Range {
  min: number
  max: number
  default?: number
}

/** What Slurm gives sessions (null while the queue does not answer); session.cpus.max cannot pass
 * its cores. */
export interface NodeSize {
  cpus: number
  memory_mb: number
  memory_mb_per_cpu: number
}

export interface SettingsView {
  settings: Settings
  node: NodeSize | null
}

/** The editable admin_settings (API 6.2); the shapes the API checks. */
export interface Settings {
  'session.cpus': Range
  'session.hours': Range
  'session.extend_step_hours': number
  'session.max_concurrent_per_person': number
  'schedule.weekly_hours_per_person': number
  'schedule.lead_minutes': Range
  'schedule.slot_minutes': number
  'schedule.asap_slack': { cpus: number }
  'schedule.reserve_slack': { cpus: number }
  'idle.warn_minutes': number
  'idle.end_minutes': number
  'idle.cpu_threshold': number
  'prep.limits': { cpus: number; minutes: number }
  'estimate.notify_earlier_minutes': number
  'project.default_quota_bytes': number
  'project.max_per_person': number
  'retention.days': number
  'retention.warn_days': number
  'egress.alert_bytes_per_day': number
  'llm.window': { start: string; hours: number; cpus: number } | null
}

export interface Client {
  id: string
  authentik_client_id: string
  authentik_application: string | null
  name: string
  slurm_account: string
  client_class: 'normal' | 'fundo'
  weekly_hours: number | null
  max_reservation_cpus: number | null
  llm_minutes_per_batch: number | null
  callback_url: string | null
  state: 'active' | 'suspended'
}

/** An active option of a service; `preference` is its place in the order (1 is tried first). */
export interface ServiceOption {
  id: string
  name: string
  image_ref: string
  digest: string
  model: string | null
  health_route: string
  preference: number
  gpus: number
  cpus: number
  max_minutes: number
  idle_minutes: number
  created_at: string
}

export type ServiceOptionCreate = Omit<ServiceOption, 'id' | 'digest' | 'preference' | 'created_at'>
export type ServiceOptionChange = Partial<Omit<ServiceOptionCreate, 'name'>>

export interface ClientCreate {
  authentik_client_id: string
  authentik_application: string
  name: string
  slurm_account: string
  client_class?: 'normal' | 'fundo'
  weekly_hours?: number | null
  max_reservation_cpus?: number | null
  llm_minutes_per_batch?: number | null
  callback_url?: string | null
}

function query(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()}` : ''
}

export interface AuditRecord {
  id: number
  at: string
  actor_kind: string
  actor: string | null
  action: string
  project: string | null
  target_kind: string | null
  target_ref: string | null
  size_bytes: number | null
  details: Record<string, unknown> | null
}

export interface EgressRecord {
  id: number
  at: string
  session_id: string | null
  project: string | null
  person: string | null
  source: string
  destination: string
  method: string | null
  bytes_out: number
  bytes_in: number
  changes: number | null
  commits: number | null
  decision: string
  block_reason: string | null
}

/** What an audit row is about. A file is never named: the audit only has the path's hash and the
 * size, shown as "1 arquivo · 128 MB · sha256 9f2c…". */
export function auditDetail(record: AuditRecord): string {
  if (record.target_kind === 'file') {
    const size = record.size_bytes !== null ? ` · ${bytes(record.size_bytes)}` : ''
    return `1 arquivo${size} · sha256 ${(record.target_ref ?? '').slice(0, 4)}…`
  }
  const details = Object.entries(record.details ?? {}).map(([k, v]) => `${k}: ${String(v)}`)
  const size = record.size_bytes !== null ? [bytes(record.size_bytes)] : []
  return [...size, ...details].join(' · ')
}

export interface AdminBatch {
  id: string
  service: string
  state: string
  items_total: number
  items_done: number
  max_ai_minutes: number
  ai_seconds_used: number
  preemptions: number
  created_at: string
  finished_at: string | null
}
