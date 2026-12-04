import { foldersOf, pickedFolder } from './dropped'
import { kindOf } from './kinds'
import { canMove, crumbs, type Entry, matching, parentOf, sorted } from './model'
import { edge, EMPTY, prune, select, step } from './selection'

const at = '2026-12-01T10:00:00Z'
const e = (name: string, type: 'file' | 'dir' = 'file', size = 1, modified_at = at): Entry => ({
  name,
  type,
  size: type === 'dir' ? null : size,
  modified_at,
  modified_by: 'ana',
  path: name,
})

test('folders first, then by name with numbers in order; size and date both ways', () => {
  const list = [e('b10.csv', 'file', 5), e('b2.csv', 'file', 50), e('zeta', 'dir'), e('Alfa', 'dir')]
  expect(sorted(list, { key: 'name', direction: 'asc' }).map((x) => x.name)).toEqual(['Alfa', 'zeta', 'b2.csv', 'b10.csv'])
  expect(sorted(list, { key: 'size', direction: 'desc' }).map((x) => x.name)).toEqual(['zeta', 'Alfa', 'b2.csv', 'b10.csv'])
})

test('search ignores case; paths, crumbs and where a move may go', () => {
  expect(matching([e('Vendas.csv'), e('notas.md')], 'VEN').map((x) => x.name)).toEqual(['Vendas.csv'])
  expect(parentOf('a/b/c.csv')).toBe('a/b')
  expect(parentOf('c.csv')).toBe('')
  expect(crumbs('a/b')).toEqual([
    { name: 'a', path: 'a' },
    { name: 'b', path: 'a/b' },
  ])
  expect(canMove(['a/x.csv'], 'b')).toBe(true)
  expect(canMove(['a/x.csv'], 'a')).toBe(false)
  expect(canMove(['a'], 'a/b')).toBe(false)
})

test('selection like Drive: click, Ctrl toggles, Shift extends, arrows step, gone items drop', () => {
  const order = ['a', 'b', 'c', 'd']
  let s = select(EMPTY, order, 'b')
  expect(s.paths).toEqual(['b'])
  s = select(s, order, 'd', { range: true })
  expect(s.paths).toEqual(['b', 'c', 'd'])
  s = select(s, order, 'c', { toggle: true })
  expect(s.paths).toEqual(['b', 'd'])
  expect(step(EMPTY, order, 1, false).paths).toEqual(['a'])
  expect(edge(EMPTY, order, true, false).paths).toEqual([order.at(-1)])
  expect(edge({ paths: [order[1]], anchor: order[1] }, order, false, true).paths).toEqual(order.slice(0, 2))
  expect(step({ paths: ['a'], anchor: 'a' }, order, 1, true).paths).toEqual(['a', 'b'])
  expect(prune({ paths: ['a', 'x'], anchor: 'x' }, order)).toEqual({ paths: ['a'], anchor: 'a' })
})

test('a picked folder keeps its tree, and every folder is created before its children', () => {
  const file = (relative: string) => Object.assign(new File(['x'], relative.split('/').at(-1)!), { webkitRelativePath: relative })
  const items = pickedFolder([file('dados/2025/a.csv'), file('dados/b.csv')])
  expect(items.map((i) => i.folder)).toEqual(['dados/2025', 'dados'])
  expect(foldersOf(items)).toEqual(['dados', 'dados/2025'])
})

test('the kind comes from the extension only', () => {
  expect(kindOf({ name: 'a.ipynb', type: 'file' }).label).toBe('Notebook')
  expect(kindOf({ name: 'B.CSV', type: 'file' }).label).toBe('Planilha')
  expect(kindOf({ name: 'LEIAME', type: 'file' }).label).toBe('Arquivo')
  expect(kindOf({ name: 'x.py', type: 'dir' }).label).toBe('Pasta')
})

test('a name already taken keeps both, as in Drive', async () => {
  const { freeName } = await import('./model')
  expect(freeName('a.csv', new Set(['b.csv']))).toBe('a.csv')
  expect(freeName('a.csv', new Set(['a.csv']))).toBe('a (1).csv')
  expect(freeName('a.csv', new Set(['a.csv', 'a (1).csv']))).toBe('a (2).csv')
  expect(freeName('LEIAME', new Set(['LEIAME']))).toBe('LEIAME (1)')
})
