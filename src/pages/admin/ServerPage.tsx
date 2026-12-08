import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import LinearProgress from '@mui/material/LinearProgress'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { ADMIN_LIVE, useLive } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { adminApi } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'

const SERVICE_STATES: Record<string, string> = {
  queued: 'na fila',
  starting: 'subindo',
  running: 'rodando',
}

const STATES: Record<string, string> = {
  ready: 'abertas',
  starting: 'iniciando',
  queued: 'na fila',
  preparing: 'preparando',
  scheduled: 'agendadas',
  ending: 'encerrando',
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Servidor (docs/TELAS.md section 4): occupancy by class, sessions by state, today's reservations,
 * and pausing new sessions. */
export default function ServerPage() {
  const api = useApi()
  const { result, reload } = useLoad(() => adminApi(api).server())
  const [error, setError] = useState<string | null>(null)
  useLive(ADMIN_LIVE, reload)

  async function toggle(paused: boolean) {
    setError(null)
    try {
      await (paused ? adminApi(api).resume() : adminApi(api).pause())
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  if (result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  const server = result.data
  const free = Math.max(0, server.cpus_total - server.cpus_used)
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3 }}>
      <Typography variant="h1">Servidor</Typography>
      {server.paused && (
        <Alert severity="warning">
          Novas sessões estão pausadas: os pedidos são recusados e nada novo começa no nó. As sessões abertas seguem até o
          fim.
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Button variant={server.paused ? 'contained' : 'outlined'} color="warning" onClick={() => void toggle(server.paused)}>
          {server.paused ? 'Liberar novas sessões' : 'Pausar novas sessões'}
        </Button>
      </Box>
      <Card variant="outlined" aria-label="Ocupação">
        <CardContent sx={{ display: 'grid', gap: 1.5 }}>
          <Typography variant="h2">
            {server.cpus_used} de {server.cpus_total} núcleos em uso · {free} livres
          </Typography>
          {server.by_class.length === 0 && <Typography color="text.secondary">Nada rodando agora.</Typography>}
          {server.by_class.map((use) => (
            <div key={use.job_class}>
              <Typography variant="body2">
                Classe {use.job_class}: {use.cpus} núcleos em {use.jobs} {use.jobs === 1 ? 'job' : 'jobs'}
              </Typography>
              <LinearProgress
                variant="determinate"
                value={server.cpus_total ? (use.cpus / server.cpus_total) * 100 : 0}
                aria-label={`Classe ${use.job_class}`}
              />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card variant="outlined" aria-label="Sessões">
        <CardContent>
          <Typography variant="h2">Sessões</Typography>
          <Typography>
            {Object.entries(server.sessions_by_state)
              .map(([state, count]) => `${count} ${STATES[state] ?? state}`)
              .join(' · ') || 'Nenhuma agora.'}
          </Typography>
        </CardContent>
      </Card>
      <Card variant="outlined" aria-label="Sessões de serviço">
        <CardContent>
          <Typography variant="h2">Sessões de serviço</Typography>
          <Typography>
            {Object.entries(server.services_by_state)
              .map(([state, count]) => `${count} ${SERVICE_STATES[state] ?? state}`)
              .join(' · ') || 'Nenhuma agora.'}
          </Typography>
        </CardContent>
      </Card>
      <Card variant="outlined" aria-label="Reservas de hoje">
        <CardContent sx={{ display: 'grid', gap: 0.5 }}>
          <Typography variant="h2">Reservas de hoje</Typography>
          {server.reservations_today.length === 0 && <Typography color="text.secondary">Nenhuma.</Typography>}
          {server.reservations_today.map((hold) => (
            <Typography key={hold.start + hold.cpus}>
              {clock(hold.start)} às {clock(hold.end)} · {hold.cpus} núcleos
            </Typography>
          ))}
        </CardContent>
      </Card>
    </Box>
  )
}
