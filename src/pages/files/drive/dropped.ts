/** A file to send and the folder (relative to the drop target) it belongs in; a folder's own
 * entry has no file, so even an empty folder is created. */
export interface Incoming {
  file: File | null
  folder: string
}

interface FsEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (ok: (file: File) => void, fail: (error: unknown) => void) => void
  createReader?: () => { readEntries: (ok: (entries: FsEntry[]) => void, fail: (error: unknown) => void) => void }
}

function readAll(dir: FsEntry): Promise<FsEntry[]> {
  const reader = dir.createReader!()
  const all: FsEntry[] = []
  // readEntries answers in batches (100 in Chrome) until an empty one.
  return new Promise((resolve, reject) => {
    const next = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(all)
        else {
          all.push(...batch)
          next()
        }
      }, reject)
    next()
  })
}

async function walk(entry: FsEntry, folder: string, out: Incoming[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, fail) => entry.file!(ok, fail))
    out.push({ file, folder })
  } else if (entry.isDirectory) {
    const inside = folder ? `${folder}/${entry.name}` : entry.name
    out.push({ file: null, folder: inside })
    for (const child of await readAll(entry)) await walk(child, inside, out)
  }
}

/** What was dropped from the computer: files, and folders with everything inside them. */
export async function droppedItems(data: DataTransfer): Promise<Incoming[]> {
  const entries = Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => (item as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.())
  if (entries.length === 0 || entries.some((e) => !e)) {
    return Array.from(data.files).map((file) => ({ file, folder: '' }))
  }
  const out: Incoming[] = []
  for (const entry of entries) await walk(entry!, '', out)
  return out
}

/** From <input webkitdirectory>: each file's folder from its relative path. */
export function pickedFolder(files: FileList | File[]): Incoming[] {
  return Array.from(files).map((file) => {
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    const cut = relative.lastIndexOf('/')
    return { file, folder: cut === -1 ? '' : relative.slice(0, cut) }
  })
}

/** Every folder the items need, parents before children. */
export function foldersOf(items: Incoming[]): string[] {
  const all = new Set<string>()
  for (const { folder } of items) {
    const parts = folder ? folder.split('/') : []
    parts.forEach((_, i) => all.add(parts.slice(0, i + 1).join('/')))
  }
  return [...all].sort((a, b) => a.split('/').length - b.split('/').length)
}
