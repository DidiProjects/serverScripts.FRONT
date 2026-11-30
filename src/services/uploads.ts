import { DetailedError, type PreviousUpload, Upload, type UploadOptions } from 'tus-js-client'
import { errorText } from '@/i18n/messages'
import type { ShellContext } from '@/remote/shell'

/** Sending files with tus to /v1/projects/{slug}/uploads (docs/ARQUITETURA.md section 5): 16 MB
 * parts, the shell's token on every request, the destination path in Upload-Metadata. Resuming after
 * the tab was closed uses tus's own URL storage, keyed by project, destination and the file's name,
 * size and date: only the upload's URL stays in the browser, never content. */

export const PART_BYTES = 16 * 1024 * 1024

export interface TusUpload {
  start(): void
  abort(shouldTerminate?: boolean): Promise<void>
  findPreviousUploads(): Promise<PreviousUpload[]>
  resumeFromPreviousUpload(previous: PreviousUpload): void
}

export type MakeUpload = (file: File, options: UploadOptions) => TusUpload

export const makeTusUpload: MakeUpload = (file, options) => new Upload(file, options)

export function uploadOptions(
  shell: ShellContext,
  slug: string,
  destination: string,
  handlers: Pick<UploadOptions, 'onProgress' | 'onSuccess' | 'onError'>,
): UploadOptions {
  return {
    endpoint: `${shell.apiBaseUrl.replace(/\/$/, '')}/v1/projects/${encodeURIComponent(slug)}/uploads`,
    chunkSize: PART_BYTES,
    retryDelays: [0, 1000, 3000, 5000, 10000],
    metadata: { path: destination },
    storeFingerprintForResuming: true,
    removeFingerprintOnSuccess: true,
    fingerprint: async (file) =>
      ['scripts', slug, destination, file.name, file.size, file.lastModified].join(':'),
    onBeforeRequest: async (request) => {
      const token = await shell.getAccessToken()
      if (token) request.setHeader('Authorization', `Bearer ${token}`)
    },
    ...handlers,
  }
}

/** The screen's words for a failed upload, from the API's problem+json when there is one. */
export function uploadErrorText(error: Error): string {
  if (error instanceof DetailedError && error.originalResponse) {
    try {
      const body = JSON.parse(error.originalResponse.getBody()) as { code?: string }
      if (body.code) return errorText(body.code)
    } catch {
      // Not JSON: fall back on the status.
    }
    if (error.originalResponse.getStatus() === 413) return errorText('quota_exceeded')
  }
  return errorText('network')
}
