import type { IApi, IEntity } from '@svar-ui/react-filemanager'
import { getMenuOptions } from '@svar-ui/react-filemanager'
import type { FileListing } from '@/services/projects'
import { badName } from '@/services/projects'

/** What the file manager needs from the project, so it can be tested without a browser. */
export interface FileOps {
  list: (path: string) => Promise<FileListing>
  mkdir: (path: string) => Promise<unknown>
  rename: (path: string, newName: string) => Promise<unknown>
  move: (paths: string[], to: string) => Promise<unknown>
  remove: (paths: string[]) => Promise<unknown>
  upload: (files: File[], folder: string) => void
  locked: () => boolean
  onError: (message: string) => void
}

export const LOCKED_TEXT = 'Renomear, mover e apagar voltam quando a sessão de quem está no projeto terminar.'
export const BAD_NAME_TEXT = 'Nome inválido: não pode ser vazio, começar com ponto nem ter barra.'

/** SVAR's ids are paths from "/"; the API's paths are relative to the project's folder. */
export function apiPath(id: string): string {
  return id === '/' ? '' : id.replace(/^\//, '')
}

function join(parent: string, name: string): string {
  return parent === '/' ? `/${name}` : `${parent}/${name}`
}

export function entities(parent: string, listing: FileListing): IEntity[] {
  return listing.items.map((item) => ({
    id: join(parent, item.name),
    type: item.type === 'dir' ? 'folder' : 'file',
    size: item.size ?? undefined,
    date: new Date(item.modified_at),
    lazy: item.type === 'dir' ? true : undefined,
  }))
}

// No copy (the API has none), no download and no "new empty file" (content never passes through
// the portal), and nothing that changes names while another person's session holds the project.
const NEVER = new Set(['copy', 'download', 'add-file'])
const WHEN_LOCKED = new Set(['move', 'paste', 'rename', 'delete'])

export function menuFor(locked: boolean) {
  return (mode?: Parameters<typeof getMenuOptions>[0]) =>
    getMenuOptions(mode ?? 'file').filter(
      (option) => !NEVER.has(String(option.id)) && !(locked && WHEN_LOCKED.has(String(option.id))),
    )
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Wires SVAR's actions to the API. An action the API refuses returns false, so the file manager
 * keeps showing what is really on disk. Returns `refresh(id)`, which reloads one folder. */
export function connect(fm: IApi, ops: FileOps) {
  const refresh = async (id: string) => {
    try {
      const listing = await ops.list(apiPath(id))
      await fm.exec('provide-data', { id, data: entities(id, listing) })
    } catch (error) {
      ops.onError(message(error))
    }
  }

  const guarded = async (work: () => Promise<unknown>, needsUnlocked = true): Promise<boolean> => {
    if (needsUnlocked && ops.locked()) {
      ops.onError(LOCKED_TEXT)
      return false
    }
    try {
      await work()
      return true
    } catch (error) {
      ops.onError(message(error))
      return false
    }
  }

  fm.intercept('request-data', ({ id }) => {
    void refresh(id)
    return false
  })

  fm.intercept('create-file', ({ file, parent }) => {
    if (file.file) {
      ops.upload([file.file], apiPath(parent))
      return false
    }
    if (file.type !== 'folder') return false
    if (badName(file.name)) {
      ops.onError(BAD_NAME_TEXT)
      return false
    }
    return guarded(() => ops.mkdir(apiPath(join(parent, file.name))), false)
  })

  fm.intercept('rename-file', ({ id, name }) => {
    if (badName(name)) {
      ops.onError(BAD_NAME_TEXT)
      return false
    }
    return guarded(() => ops.rename(apiPath(id), name))
  })

  fm.intercept('move-files', ({ ids, target }) => guarded(() => ops.move(ids.map(apiPath), apiPath(target))))
  fm.intercept('delete-files', ({ ids }) => guarded(() => ops.remove(ids.map(apiPath))))
  fm.intercept('copy-files', () => false)
  fm.intercept('download-file', () => false)
  fm.intercept('open-file', () => false)

  void refresh('/')
  return refresh
}
