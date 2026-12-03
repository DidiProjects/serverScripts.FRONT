import type { Api } from './api'
import type { Limits } from './newSession'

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
  limits: Limits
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
  /** Its sessions reach the internet (through the egress proxy, each connection logged). */
  internet?: boolean
  lock: { session_id: string; username: string; by: string; state: string; until: string } | null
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

/** The IDEs' own files (caches, settings, history, the project's library): the session's home,
 * at the project's top (serverScripts.INFRA). Not the person's work, so the portal never lists it. */
export const IDE_FOLDER = '.ide'

export const projectsApi = (api: Api) => ({
  me: () => api.get<Me>('/v1/me'),
  project: (slug: string) => api.get<ProjectDetail>(`/v1/projects/${encodeURIComponent(slug)}`),
  files: (slug: string, path: string) =>
    api
      .get<FileListing>(`/v1/projects/${encodeURIComponent(slug)}/files?path=${encodeURIComponent(path)}`)
      .then((listing) =>
        path === '' ? { ...listing, items: listing.items.filter((item) => item.name !== IDE_FOLDER) } : listing,
      ),
  mkdir: (slug: string, path: string) => api.post(`/v1/projects/${encodeURIComponent(slug)}/files/folders`, { path }),
  rename: (slug: string, path: string, newName: string) =>
    api.post(`/v1/projects/${encodeURIComponent(slug)}/files/rename`, { path, new_name: newName }),
  move: (slug: string, paths: string[], to: string) =>
    api.post<{ count: number }>(`/v1/projects/${encodeURIComponent(slug)}/files/move`, { paths, to }),
  close: (slug: string) =>
    api.del<{ slug: string; state: 'closed' | 'closing' }>(`/v1/projects/${encodeURIComponent(slug)}`, {
      confirm: slug,
    }),
  remove: (slug: string, paths: string[]) =>
    api.post<{ count: number }>(`/v1/projects/${encodeURIComponent(slug)}/files/delete`, { paths }),
})

/** A name the API would refuse as invalid_path, checked before asking it. */
export function badName(name: string): boolean {
  return !name.trim() || name.includes('/') || name.includes('\\') || name.startsWith('.')
}
