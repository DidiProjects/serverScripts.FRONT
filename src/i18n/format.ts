/** Sizes and dates as the screens show them, in pt-BR. */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function bytes(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  let size = value
  let unit = 0
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024
    unit += 1
  }
  const digits = unit === 0 || size >= 100 ? 0 : 1
  return `${size.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits })} ${UNITS[unit]}`
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function date(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR')
}
