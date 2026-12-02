import type { IApi } from '@svar-ui/react-filemanager'
import { apiPath, BAD_NAME_TEXT, connect, entities, type FileOps, LOCKED_TEXT, menuFor, oneClickBack, parentOf } from './fileManager'

/** SVAR's bus as the adapter sees it: the intercepts it registers, and what it executes. */
function fakeFm(paths: string[] = ['/'], activePanel = 0) {
  const handlers = new Map<string, (ev: never) => unknown>()
  const executed: { action: string; params: unknown }[] = []
  const fm = {
    intercept: (action: string, cb: (ev: never) => unknown) => handlers.set(action, cb),
    exec: async (action: string, params: unknown) => {
      executed.push({ action, params })
    },
    getState: () => ({ activePanel, panels: paths.map((path) => ({ path })) }),
  } as unknown as IApi
  const run = (action: string, ev: unknown) => handlers.get(action)!(ev as never)
  return { fm, run, executed }
}

function fakeOps(changes: Partial<FileOps> = {}) {
  const ops = {
    list: vi.fn(async (path: string) => ({
      path,
      items: [
        { name: 'dados', type: 'dir' as const, size: null, modified_at: '2026-11-20T10:00:00Z', modified_by: 'ana' },
        { name: 'a.csv', type: 'file' as const, size: 10, modified_at: '2026-11-21T10:00:00Z', modified_by: 'ana' },
      ],
    })),
    mkdir: vi.fn(async () => ({})),
    rename: vi.fn(async () => ({})),
    move: vi.fn(async () => ({})),
    remove: vi.fn(async () => ({})),
    upload: vi.fn(),
    locked: () => false,
    onError: vi.fn(),
    ...changes,
  }
  return ops
}

test('paths: SVAR ids from "/" become the API paths of the project folder', () => {
  expect(apiPath('/')).toBe('')
  expect(apiPath('/dados/a.csv')).toBe('dados/a.csv')
  expect(entities('/dados', { path: 'dados', items: [{ name: 'x', type: 'dir', size: null, modified_at: '2026-11-20T10:00:00Z', modified_by: null }] })).toEqual([
    { id: '/dados/x', type: 'folder', size: undefined, date: new Date('2026-11-20T10:00:00Z'), lazy: true },
  ])
})

test('the root loads at start, and a folder loads when opened', async () => {
  const { fm, run, executed } = fakeFm()
  const ops = fakeOps()
  connect(fm, ops)
  await vi.waitFor(() => expect(executed).toHaveLength(1))
  expect(ops.list).toHaveBeenCalledWith('')
  expect(executed[0]).toMatchObject({ action: 'provide-data', params: { id: '/' } })
  expect(run('request-data', { id: '/dados' })).toBe(false)
  await vi.waitFor(() => expect(executed).toHaveLength(2))
  expect(ops.list).toHaveBeenLastCalledWith('dados')
  expect(executed[1]).toMatchObject({ action: 'provide-data', params: { id: '/dados', data: [{ id: '/dados/dados' }, { id: '/dados/a.csv' }] } })
})

test('an upload goes to tus, not into the tree; a folder is created on the server', async () => {
  const { fm, run } = fakeFm()
  const ops = fakeOps()
  connect(fm, ops)
  const file = new File(['x'], 'a.csv')
  expect(run('create-file', { file: { name: 'a.csv', file }, parent: '/dados' })).toBe(false)
  expect(ops.upload).toHaveBeenCalledWith([file], 'dados')
  expect(await run('create-file', { file: { name: 'novos', type: 'folder' }, parent: '/dados' })).toBe(true)
  expect(ops.mkdir).toHaveBeenCalledWith('dados/novos')
  expect(run('create-file', { file: { name: 'vazio.txt', type: 'file' }, parent: '/' })).toBe(false)
  expect(run('create-file', { file: { name: '.oculta', type: 'folder' }, parent: '/' })).toBe(false)
  expect(ops.onError).toHaveBeenCalledWith(BAD_NAME_TEXT)
})

test('rename, move and delete reach the API with project paths; a refusal keeps the tree', async () => {
  const { fm, run } = fakeFm()
  const ops = fakeOps({ move: vi.fn(async () => Promise.reject(new Error('Já existe um item com esse nome.'))) })
  connect(fm, ops)
  expect(await run('rename-file', { id: '/dados/a.csv', name: 'b.csv' })).toBe(true)
  expect(ops.rename).toHaveBeenCalledWith('dados/a.csv', 'b.csv')
  expect(await run('delete-files', { ids: ['/a.csv', '/dados'] })).toBe(true)
  expect(ops.remove).toHaveBeenCalledWith(['a.csv', 'dados'])
  expect(await run('move-files', { ids: ['/a.csv'], target: '/dados' })).toBe(false)
  expect(ops.move).toHaveBeenCalledWith(['a.csv'], 'dados')
  expect(ops.onError).toHaveBeenCalledWith('Já existe um item com esse nome.')
})

test('nothing copies, downloads or opens a file', () => {
  const { fm, run } = fakeFm()
  connect(fm, fakeOps())
  expect(run('copy-files', { ids: ['/a.csv'], target: '/dados' })).toBe(false)
  expect(run('download-file', { id: '/a.csv' })).toBe(false)
  expect(run('open-file', { id: '/a.csv' })).toBe(false)
})

test("another person's session: uploads go on, the rest is refused and said", async () => {
  const { fm, run } = fakeFm()
  const ops = fakeOps({ locked: () => true })
  connect(fm, ops)
  expect(await run('delete-files', { ids: ['/a.csv'] })).toBe(false)
  expect(ops.remove).not.toHaveBeenCalled()
  expect(ops.onError).toHaveBeenCalledWith(LOCKED_TEXT)
  run('create-file', { file: { name: 'a.csv', file: new File(['x'], 'a.csv') }, parent: '/' })
  expect(ops.upload).toHaveBeenCalled()
})

test('the menus: no copy, download or new empty file; locked leaves only what adds', () => {
  const ids = (options: { id?: string | number }[]) => options.map((o) => o.id).filter(Boolean)
  expect(ids(menuFor(false)('file'))).toEqual(['move', 'paste', 'rename', 'delete'])
  expect(ids(menuFor(false)('multiselect'))).toEqual(['move', 'delete'])
  expect(ids(menuFor(false)('add'))).toEqual(['add-folder', 'upload'])
  expect(ids(menuFor(true)('file'))).toEqual([])
  expect(ids(menuFor(true)('add'))).toEqual(['add-folder', 'upload'])
})

/** The file manager's frame with one row inside, whose click SVAR turns into `select-file`. */
function frame(onClick: (row: HTMLElement) => void, panel?: number) {
  const node = document.createElement('div')
  const holder = document.createElement('div')
  if (panel !== undefined) holder.setAttribute('data-panel', String(panel))
  const row = document.createElement('div')
  holder.append(row)
  node.append(holder)
  row.addEventListener('click', () => onClick(row))
  const dblclicks = vi.fn()
  row.addEventListener('dblclick', dblclicks)
  const click = (detail = 1) => row.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  const dblclick = () => row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }))
  const key = () => row.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowUp' }))
  return { node, row, click, dblclick, key, dblclicks }
}

test('parentOf: one folder up, down to the root', () => {
  expect(parentOf('/dados/2026/nov')).toBe('/dados/2026')
  expect(parentOf('/dados')).toBe('/')
})

test('one click on the parent-folder row goes up and leaves the folder it came from selected', () => {
  const { fm, run, executed } = fakeFm(['/dados/2026'])
  const back = oneClickBack()
  back.connect(fm)
  let result: unknown
  const { node, click } = frame(() => (result = run('select-file', { type: 'navigation' })))
  back.attach(node)
  click()
  expect(result).toBe(false)
  expect(executed).toEqual([{ action: 'set-path', params: { id: '/dados', panel: 0, selected: ['/dados/2026'] } }])
})

test('the double click after it goes up only once, and opens nothing that lands under the pointer', () => {
  const { fm, run, executed } = fakeFm(['/dados'])
  const back = oneClickBack()
  back.connect(fm)
  const { node, click, dblclick, dblclicks } = frame(() => run('select-file', { type: 'navigation' }))
  back.attach(node)
  click(1)
  click(2)
  dblclick()
  expect(dblclicks).not.toHaveBeenCalled()
  expect(executed.filter((e) => e.action === 'set-path')).toHaveLength(2)
})

test('a click and a double click on a folder or file only select and open, as before', () => {
  const { fm, run, executed } = fakeFm(['/dados'])
  const back = oneClickBack()
  back.connect(fm)
  const results: unknown[] = []
  const { node, click, dblclick, dblclicks } = frame(() => results.push(run('select-file', { id: '/dados/a.csv' })))
  back.attach(node)
  click(1)
  click(2)
  dblclick()
  expect(results).toEqual([undefined, undefined])
  expect(dblclicks).toHaveBeenCalledTimes(1)
  expect(executed).toEqual([])
})

test('the arrow keys landing on the parent-folder row only select it', () => {
  const { fm, run, executed } = fakeFm(['/dados'])
  const back = oneClickBack()
  back.connect(fm)
  const { node, row, click, key } = frame(() => {})
  back.attach(node)
  let result: unknown
  row.addEventListener('keydown', () => (result = run('select-file', { type: 'navigation' })))
  key()
  expect(result).toBeUndefined()
  click()
  key()
  expect(result).toBeUndefined()
  expect(executed).toEqual([])
})

test('in two panels, the click goes up in the panel it was made in; nothing above the root', () => {
  const { fm, run, executed } = fakeFm(['/', '/dados/x'], 0)
  const back = oneClickBack()
  back.connect(fm)
  const right = frame(() => run('select-file', { type: 'navigation' }), 1)
  const detach = back.attach(right.node)
  right.click()
  expect(executed).toEqual([{ action: 'set-path', params: { id: '/dados', panel: 1, selected: ['/dados/x'] } }])
  detach()
  const left = frame(() => run('select-file', { type: 'navigation' }), 0)
  back.attach(left.node)
  left.click()
  expect(executed).toHaveLength(1)
})
