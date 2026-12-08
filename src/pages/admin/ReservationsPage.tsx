import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { ADMIN_LIVE, useLive } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { adminApi, type Hold } from '@/services/admin'
import { useApi } from '@/services/api'

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Reservas (docs/TELAS.md section 7): the coming reservations by day, without whose (a booked
 * session and a service look the same here), and the daily AI window. */
export default function ReservationsPage() {
  const api = useApi()
  const admin = adminApi(api)
  const queue = useLoad(() => admin.queue())
  const settings = useLoad(() => admin.settings())
  useLive(ADMIN_LIVE, queue.reload)

  if (queue.result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (queue.result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{queue.result.error.message}</Alert>
  const days = new Map<string, Hold[]>()
  for (const hold of [...queue.result.data.reservations].sort((a, b) => a.start.localeCompare(b.start))) {
    const day = new Date(hold.start).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
    days.set(day, [...(days.get(day) ?? []), hold])
  }
  const window = settings.result.state === 'ready' ? settings.result.data.settings['llm.window'] : null
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Reservas</Typography>
      <Typography color="text.secondary">
        {window
          ? `Janela da IA: todo dia às ${window.start} (UTC), ${window.hours} h, ${window.cpus} núcleos.`
          : 'Sem janela da IA.'}
      </Typography>
      {days.size === 0 && <Typography color="text.secondary">Nenhuma reserva à frente.</Typography>}
      {[...days.entries()].map(([day, holds]) => (
        <Box key={day} sx={{ display: 'grid', gap: 0.5 }} aria-label={day} role="group">
          <Typography variant="subtitle1" sx={{ textTransform: 'capitalize' }}>
            {day}
          </Typography>
          {holds.map((hold) => (
            <Typography key={hold.start + hold.cpus}>
              {clock(hold.start)} às {clock(hold.end)} · {hold.cpus} núcleos
            </Typography>
          ))}
        </Box>
      ))}
    </Box>
  )
}
