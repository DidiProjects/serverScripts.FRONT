import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DetailedError, type PreviousUpload, type UploadOptions } from 'tus-js-client'
import { fakeShell } from '@/standalone/FakeShell'
import { WithShell } from '@/test/fakeShell'
import { PART_BYTES, uploadOptions } from '@/services/uploads'
import type { MakeUpload } from '@/services/uploads'
import { UploadPanel } from './drive/UploadPanel'
import { useUploads } from './useUploads'

/** A tus upload driven by the test: what it was given, and its callbacks to call. */
class FakeUpload {
  static made: FakeUpload[] = []
  static previous: PreviousUpload[] = []
  started = 0
  aborted: boolean[] = []
  resumedFrom: PreviousUpload | null = null
  constructor(
    readonly file: File,
    readonly options: UploadOptions,
  ) {
    FakeUpload.made.push(this)
  }
  start() {
    this.started += 1
  }
  async abort(terminate = false) {
    this.aborted.push(terminate)
  }
  async findPreviousUploads() {
    return FakeUpload.previous
  }
  resumeFromPreviousUpload(previous: PreviousUpload) {
    this.resumedFrom = previous
  }
}

const make = (file: File, options: UploadOptions) => new FakeUpload(file, options)

beforeEach(() => {
  FakeUpload.made = []
  FakeUpload.previous = []
})

/** The file manager hands files to the hook; here an input does, for the folder "dados". */
function Harness({ onDone, make }: { onDone: (folder: string) => void; make: MakeUpload }) {
  const { rows, add, pause, resume, cancel, clear } = useUploads('painel', onDone, make)
  return (
    <>
      <input type="file" multiple aria-label="Arquivos para enviar" onChange={(e) => add(Array.from(e.target.files ?? []), 'dados')} />
      <UploadPanel rows={rows} onPause={pause} onResume={resume} onCancel={cancel} onClear={clear} />
    </>
  )
}

function mount(onDone: (folder: string) => void = () => {}) {
  render(
    <WithShell shell={fakeShell({ apiBaseUrl: 'http://api.test' })}>
      <Harness onDone={onDone} make={make} />
    </WithShell>,
  )
}

async function choose(...files: File[]) {
  await userEvent.upload(screen.getByLabelText('Arquivos para enviar'), files)
  await screen.findByRole('region', { name: 'Envios' })
}

test('several files go to the folder on screen, with progress and "Enviado e conferido"', async () => {
  const onDone = vi.fn()
  mount(onDone)
  await choose(new File(['a'.repeat(100)], 'a.csv'), new File(['b'], 'b.csv'))
  const [first, second] = FakeUpload.made
  expect(first.options.metadata).toEqual({ path: 'dados/a.csv' })
  expect(second.options.metadata).toEqual({ path: 'dados/b.csv' })
  await vi.waitFor(() => expect(first.started).toBe(1))

  act(() => first.options.onProgress?.(50, 100))
  const row = screen.getByLabelText('Envio de a.csv')
  expect(row).toHaveTextContent('50 B de 100 B')
  act(() => first.options.onSuccess?.({ lastResponse: null as never }))
  expect(row).toHaveTextContent('Enviado e conferido')
  expect(onDone).toHaveBeenCalledExactlyOnceWith('dados')
})

test('pause, continue and cancel; cancelling frees the space on the server', async () => {
  mount()
  await choose(new File(['x'], 'grande.bin'))
  const [upload] = FakeUpload.made
  await vi.waitFor(() => expect(upload.started).toBe(1))
  const row = screen.getByLabelText('Envio de grande.bin')

  await userEvent.click(within(row).getByRole('button', { name: 'Pausar' }))
  expect(upload.aborted).toEqual([false])
  expect(row).toHaveTextContent('pausado')
  await userEvent.click(within(row).getByRole('button', { name: 'Continuar' }))
  expect(upload.started).toBe(2)
  await userEvent.click(within(row).getByRole('button', { name: 'Cancelar' }))
  expect(upload.aborted).toEqual([false, true])
  expect(screen.queryByLabelText('Envio de grande.bin')).toBeNull()
})

test('the same file again resumes the upload left when the tab closed', async () => {
  FakeUpload.previous = [{ uploadUrl: 'http://api.test/v1/projects/painel/uploads/u1' } as PreviousUpload]
  mount()
  await choose(new File(['x'], 'a.csv'))
  const [upload] = FakeUpload.made
  await vi.waitFor(() => expect(upload.started).toBe(1))
  expect(upload.resumedFrom?.uploadUrl).toBe('http://api.test/v1/projects/painel/uploads/u1')
})

test('a quota refusal is said in the screen words and can be tried again', async () => {
  mount()
  await choose(new File(['x'], 'enorme.bin'))
  const [upload] = FakeUpload.made
  const response = {
    getStatus: () => 413,
    getHeader: () => undefined,
    getBody: () => JSON.stringify({ code: 'quota_exceeded', status: 413 }),
    getUnderlyingObject: () => null,
  }
  const error = Object.assign(new DetailedError('refused'), { originalResponse: response })
  act(() => upload.options.onError?.(error as never))
  const row = screen.getByLabelText('Envio de enorme.bin')
  expect(row).toHaveTextContent('O espaço do projeto acabou.')
  expect(within(row).getByRole('button', { name: 'Continuar' })).toBeInTheDocument()
})

test('the real options: endpoint, 16 MB parts, the token on every request, resumable', async () => {
  const shell = fakeShell({ apiBaseUrl: 'http://api.test/', getAccessToken: async () => 'tk' })
  const options = uploadOptions(shell, 'painel', 'dados/a.csv', {})
  expect(options.endpoint).toBe('http://api.test/v1/projects/painel/uploads')
  expect(options.chunkSize).toBe(PART_BYTES)
  expect(options.storeFingerprintForResuming).toBe(true)
  const headers: Record<string, string> = {}
  await options.onBeforeRequest?.({ setHeader: (k: string, v: string) => (headers[k] = v) } as never)
  expect(headers).toEqual({ Authorization: 'Bearer tk' })
  const file = new File(['x'], 'a.csv', { lastModified: 7 })
  expect(await options.fingerprint?.(file, options)).toBe('scripts:painel:dados/a.csv:a.csv:1:7')
})

test('a final refusal is not tried again; the network and the server failing are', async () => {
  const { shouldRetry } = await import('@/services/uploads')
  const refused = (status: number, code?: string) =>
    Object.assign(new DetailedError('refused'), {
      originalResponse: {
        getStatus: () => status,
        getHeader: () => undefined,
        getBody: () => (code ? JSON.stringify({ code, status }) : ''),
        getUnderlyingObject: () => null,
      },
    })
  expect(shouldRetry(refused(409, 'already_exists'))).toBe(false)
  expect(shouldRetry(refused(413, 'quota_exceeded'))).toBe(false)
  expect(shouldRetry(refused(400))).toBe(false)
  expect(shouldRetry(refused(409))).toBe(true)
  expect(shouldRetry(refused(503))).toBe(true)
  expect(shouldRetry(new Error('network down'))).toBe(true)
})

test('leaving the page while sending asks first; nothing is asked once it is sent', async () => {
  mount()
  await choose(new File(['x'], 'a.csv'))
  const [upload] = FakeUpload.made
  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(leave()).toBe(true)
  act(() => upload.options.onSuccess?.({ lastResponse: null as never }))
  expect(leave()).toBe(false)
})
