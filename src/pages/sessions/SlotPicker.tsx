import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { type Availability, starts } from '@/services/newSession'

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** The next days' free periods only, in 30-minute blocks, as a list per day (works on a phone as
 * on a desk). */
export function SlotPicker({
  availability,
  chosen,
  onChoose,
}: {
  availability: Availability | null
  chosen: string | null
  onChoose: (start: string) => void
}) {
  if (!availability) return <Skeleton variant="rounded" height={160} />
  const all = starts(availability)
  if (all.length === 0) {
    return <Alert severity="info">Nenhum período livre nos próximos dias para esse tamanho. Tente menos núcleos ou menos horas.</Alert>
  }
  const days = new Map<string, string[]>()
  for (const start of all) {
    const day = new Date(start).toDateString()
    days.set(day, [...(days.get(day) ?? []), start])
  }
  return (
    <Box sx={{ display: 'grid', gap: 2 }} aria-label="Períodos livres" role="group">
      {[...days.values()].map((day) => (
        <Box key={day[0]} sx={{ display: 'grid', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ textTransform: 'capitalize' }}>
            {dayLabel(day[0])}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {day.map((start) => (
              <Chip
                key={start}
                label={clock(start)}
                color={chosen === start ? 'primary' : 'default'}
                variant={chosen === start ? 'filled' : 'outlined'}
                onClick={() => onChoose(start)}
                aria-pressed={chosen === start}
              />
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
