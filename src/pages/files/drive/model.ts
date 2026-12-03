import type { FileItem } from '@/services/projects'

export type SortKey = 'name' | 'modified_at' | 'size'
export interface Sort {
  key: SortKey
  direction: 'asc' | 'desc'
}

/** A listed item with its path from the project's folder. */
export interface Entry extends FileItem {
  path: string
}

export function join(folder: string, name: string): string {
  return folder ? `${folder}/${name}` : name
}

export function parentOf(path: string): string {
  const cut = path.lastIndexOf('/')
  return cut === -1 ? '' : path.slice(0, cut)
}

export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/** The breadcrumb: the project, then each folder down to `path`. */
export function crumbs(path: string): { name: string; path: string }[] {
  const parts = path ? path.split('/') : []
  return parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join('/') }))
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Folders first, like Drive, then the chosen order. */
export function sorted(entries: Entry[], sort: Sort): Entry[] {
  const sign = sort.direction === 'asc' ? 1 : -1
  return [...entries].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
    const order =
      sort.key === 'name'
        ? collator.compare(a.name, b.name)
        : sort.key === 'size'
          ? (a.size ?? 0) - (b.size ?? 0)
          : a.modified_at.localeCompare(b.modified_at)
    return (order || collator.compare(a.name, b.name)) * sign
  })
}

export function matching(entries: Entry[], query: string): Entry[] {
  const words = query.trim().toLocaleLowerCase('pt-BR')
  return words ? entries.filter((e) => e.name.toLocaleLowerCase('pt-BR').includes(words)) : entries
}

/** A folder cannot go into itself or into one of its own folders. */
export function canMove(paths: string[], to: string): boolean {
  return paths.every((p) => parentOf(p) !== to && to !== p && !to.startsWith(`${p}/`))
}

/** Password managers (1Password, Bitwarden, LastPass) offer themselves in any text field; on a folder
 * name their overlay covered the field and, in production, kept the dialog from being used. */
export const NO_PASSWORD_MANAGER = { 'data-1p-ignore': 'true', 'data-bwignore': 'true', 'data-lpignore': 'true' }

/** A free name like Drive's "keep both": "a.csv" taken becomes "a (1).csv", then "a (2).csv". */
export function freeName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name
  const dot = name.lastIndexOf('.')
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  for (let i = 1; ; i++) {
    const candidate = `${stem} (${i})${ext}`
    if (!taken.has(candidate)) return candidate
  }
}
