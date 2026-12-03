import { useCallback, useRef, useState } from 'react'
import { useShell } from '@/remote/shell'
import { makeTusUpload, type MakeUpload, type TusUpload, uploadErrorText, uploadOptions } from '@/services/uploads'

export interface UploadRow {
  id: string
  name: string
  size: number
  sent: number
  bytesPerSecond: number
  status: 'sending' | 'paused' | 'done' | 'error'
  error?: string
}

let nextId = 0

/** The uploads of this screen: start (resuming a previous one of the same file when there is),
 * pause, continue and cancel. `onDone` runs with the upload's folder when one is sent and checked. */
export function useUploads(slug: string, onDone: (folder: string) => void, make: MakeUpload = makeTusUpload) {
  const shell = useShell()
  const [rows, setRows] = useState<UploadRow[]>([])
  const uploads = useRef(new Map<string, TusUpload>())

  const update = useCallback((id: string, changes: Partial<UploadRow>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...changes } : row)))
  }, [])

  const add = useCallback(
    (files: File[], folder: string) => {
      for (const file of files) {
        const id = `u${(nextId += 1)}`
        const destination = folder ? `${folder}/${file.name}` : file.name
        let last = { at: Date.now(), sent: 0 }
        const upload = make(
          file,
          uploadOptions(shell, slug, destination, {
            onProgress: (sent) => {
              const now = Date.now()
              const seconds = (now - last.at) / 1000
              const bytesPerSecond = seconds > 0 ? (sent - last.sent) / seconds : 0
              last = { at: now, sent }
              update(id, { sent, bytesPerSecond, status: 'sending' })
            },
            onSuccess: () => {
              update(id, { sent: file.size, status: 'done' })
              onDone(folder)
            },
            onError: (error) => update(id, { status: 'error', error: uploadErrorText(error) }),
          }),
        )
        uploads.current.set(id, upload)
        setRows((current) => [
          ...current,
          { id, name: file.name, size: file.size, sent: 0, bytesPerSecond: 0, status: 'sending' },
        ])
        void upload.findPreviousUploads().then((previous) => {
          if (previous.length > 0) upload.resumeFromPreviousUpload(previous[0])
          upload.start()
        })
      }
    },
    [make, onDone, shell, slug, update],
  )

  const pause = useCallback(
    (id: string) => {
      void uploads.current.get(id)?.abort(false)
      update(id, { status: 'paused', bytesPerSecond: 0 })
    },
    [update],
  )

  const resume = useCallback(
    (id: string) => {
      uploads.current.get(id)?.start()
      update(id, { status: 'sending' })
    },
    [update],
  )

  const cancel = useCallback((id: string) => {
    // Terminating it frees its share of the project's quota on the server.
    void uploads.current.get(id)?.abort(true)
    uploads.current.delete(id)
    setRows((current) => current.filter((row) => row.id !== id))
  }, [])

  /** Drops the finished and failed lines; what is still sending stays. */
  const clear = useCallback(() => {
    setRows((current) => {
      const kept = current.filter((row) => row.status === 'sending' || row.status === 'paused')
      for (const row of current) if (!kept.includes(row)) uploads.current.delete(row.id)
      return kept
    })
  }, [])

  return { rows, add, pause, resume, cancel, clear }
}
