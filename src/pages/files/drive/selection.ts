/** Drive's selection: a click picks one, Ctrl/Cmd toggles, Shift extends from the anchor. Pure, so
 * the explorer keeps it in state and the tests call it directly. */
export interface Selection {
  paths: string[]
  anchor: string | null
}

export const EMPTY: Selection = { paths: [], anchor: null }

export function select(
  current: Selection,
  order: string[],
  path: string,
  how: { toggle?: boolean; range?: boolean } = {},
): Selection {
  if (how.range && current.anchor && order.includes(current.anchor)) {
    const [a, b] = [order.indexOf(current.anchor), order.indexOf(path)].sort((x, y) => x - y)
    const span = order.slice(a, b + 1)
    const paths = how.toggle ? [...new Set([...current.paths, ...span])] : span
    return { paths, anchor: current.anchor }
  }
  if (how.toggle) {
    const has = current.paths.includes(path)
    return { paths: has ? current.paths.filter((p) => p !== path) : [...current.paths, path], anchor: path }
  }
  return { paths: [path], anchor: path }
}

/** Arrow keys: the next or previous item, extending with Shift. */
export function step(current: Selection, order: string[], delta: number, extend: boolean): Selection {
  if (order.length === 0) return current
  const last = current.paths.at(-1)
  const at = last === undefined ? (delta > 0 ? -1 : order.length) : order.indexOf(last)
  const next = order[Math.min(order.length - 1, Math.max(0, at + delta))]
  if (!extend) return { paths: [next], anchor: next }
  return select({ ...current, anchor: current.anchor ?? last ?? next }, order, next, { range: true })
}

/** Home and End: the first or last item, extending with Shift. */
export function edge(current: Selection, order: string[], last: boolean, extend: boolean): Selection {
  if (order.length === 0) return current
  const target = last ? order[order.length - 1] : order[0]
  if (!extend) return { paths: [target], anchor: target }
  return select({ ...current, anchor: current.anchor ?? current.paths.at(-1) ?? target }, order, target, { range: true })
}

/** Keeps only what is still listed (after a reload, a rename or a delete). */
export function prune(current: Selection, order: string[]): Selection {
  const paths = current.paths.filter((p) => order.includes(p))
  return paths.length === current.paths.length ? current : { paths, anchor: paths.at(-1) ?? null }
}
