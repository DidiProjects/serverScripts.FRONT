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
    onShouldRetry: shouldRetry,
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

function problemCode(error: DetailedError): string | undefined {
  try {
    return (JSON.parse(error.originalResponse?.getBody() ?? '') as { code?: string }).code
  } catch {
    return undefined
  }
}

// tus retries a 409 by default (an offset out of step, worth asking again), but this API also
// answers 409 for a name already taken: retried, an upload sat at "0 B" forever (production,
// 2026-12-03). Only the network, the server's own failures and a busy resource are tried again.
const FINAL_CODES = new Set(['already_exists', 'quota_exceeded', 'invalid_path', 'not_found', 'forbidden', 'unauthorized'])

export function shouldRetry(error: Error): boolean {
  if (!(error instanceof DetailedError) || !error.originalResponse) return true
  const status = error.originalResponse.getStatus()
  const code = problemCode(error)
  if (code && FINAL_CODES.has(code)) return false
  return status >= 500 || status === 409 || status === 423 || status === 429
}

/** The screen's words for a failed upload, from the API's problem+json when there is one. */
export function uploadErrorText(error: Error): string {
  if (error instanceof DetailedError && error.originalResponse) {
    const code = problemCode(error)
    if (code) return errorText(code)
    if (error.originalResponse.getStatus() === 413) return errorText('quota_exceeded')
  }
  return errorText('network')
}
