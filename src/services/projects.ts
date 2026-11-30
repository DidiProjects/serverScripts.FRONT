import type { Api } from './api'

export interface ProjectSummary {
  slug: string
  name: string
  kind: 'individual' | 'team' | string
  members: number
}

export interface Me {
  username: string
  display_name: string | null
  is_admin: boolean
  projects: ProjectSummary[]
}

export interface ProjectDetail {
  slug: string
  name: string
  kind: string
  members: { username: string; display_name: string | null }[]
  disk: { used: number; quota: number }
  last_used_at: string
  expires_at: string
  class: string
  lock: { session_id: string; by: string; state: string; until: string } | null
}

export interface FileItem {
  name: string
  type: 'file' | 'dir'
  size: number | null
  modified_at: string
  modified_by: string | null
}

export interface FileListing {
  path: string
  items: FileItem[]
}

export const projectsApi = (api: Api) => ({
  me: () => api.get<Me>('/v1/me'),
  project: (slug: string) => api.get<ProjectDetail>(`/v1/projects/${encodeURIComponent(slug)}`),
  files: (slug: string, path: string) =>
    api.get<FileListing>(`/v1/projects/${encodeURIComponent(slug)}/files?path=${encodeURIComponent(path)}`),
})
