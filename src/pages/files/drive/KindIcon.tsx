import { kindOf } from './kinds'

export function KindIcon({ entry, size = 22 }: { entry: { name: string; type: 'file' | 'dir' }; size?: number }) {
  const { Icon, color } = kindOf(entry)
  return <Icon aria-hidden="true" sx={{ color, fontSize: size, flexShrink: 0 }} />
}
