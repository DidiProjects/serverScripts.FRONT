import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useEffect } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'
import { useEvents, useEventsHealthy } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { useNow } from '@/hooks/useNow'
import { dateTime } from '@/i18n/format'
import { endReasons } from '@/i18n/messages'
import { useApi } from '@/services/api'
import { IDE_NAMES, type Session, sessionsApi } from '@/services/sessions'
import { SessionActions } from './SessionActions'
import { SessionCard } from './SessionCard'

const LIVE_TYPES = [
  'session.preparing',
  'session.queued',
  'session.estimate_changed',
  'session.starting',
  'session.ready',
  'session.ending',
  'session.idle_warning',
  'session.ended',
  'project.locked',
  'project.unlocked',
]
const POLL_MS = 15_000

/** Sessões (docs/TELAS.md section 3): the open ones as cards, then the history. */
export default function SessionsPage() {
  const api = useApi()
  const now = useNow()
  const active = useLoad(() => sessionsApi(api).list('active'))
  const past = useLoad(() => sessionsApi(api).list('past'))
  const healthy = useEventsHealthy()
  const created = (useLocation().state as { created?: string } | null)?.created
  // The notice stays only while the session just asked for is on its way: once it is ready, its card
  // has the button that opens it.
  const items = active.result.state === 'ready' ? active.result.data.items : []
  const waiting = created !== undefined && items.some((s) => s.id === created && s.state !== 'ready')
  const reload = () => {
    active.reload()
    past.reload()
  }

  useEvents(LIVE_TYPES, reload)
  // The stream down for 30 s: poll until it is back (docs/ARQUITETURA.md section 4).
  const reloadActive = active.reload
  useEffect(() => {
    if (healthy) return
    const timer = setInterval(reloadActive, POLL_MS)
    return () => clearInterval(timer)
  }, [healthy, reloadActive])

  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3 }}>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="h1" sx={{ flex: 1 }}>
          Sessões de IDE
        </Typography>
        <Button component={RouterLink} to="nova" variant="contained">
          Nova sessão
        </Button>
      </Box>
      {waiting && (
        <Alert severity="info">Sessão pedida. O botão para abrir aparece no cartão dela assim que estiver pronta.</Alert>
      )}
      {active.result.state === 'loading' && <Skeleton variant="rounded" height={140} />}
      {active.result.state === 'error' && <Alert severity="error">{active.result.error.message}</Alert>}
      {active.result.state === 'ready' &&
        (active.result.data.items.length === 0 ? (
          <Typography color="text.secondary">Nenhuma sessão aberta ou na fila.</Typography>
        ) : (
          <Box sx={{ display: 'grid', gap: 2 }}>
            {active.result.data.items.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                now={now}
                onChanged={reload}
                actions={<SessionActions session={session} onChanged={reload} />}
              />
            ))}
          </Box>
        ))}
      <Typography variant="h2">Histórico</Typography>
      {past.result.state === 'ready' && <History items={past.result.data.items} />}
    </Box>
  )
}

function History({ items }: { items: Session[] }) {
  if (items.length === 0) return <Typography color="text.secondary">Nada por aqui ainda.</Typography>
  return (
    <Table size="small" aria-label="Histórico">
      <TableHead>
        <TableRow>
          <TableCell>Projeto</TableCell>
          <TableCell>IDE</TableCell>
          <TableCell>Tamanho pedido</TableCell>
          <TableCell>Quando</TableCell>
          <TableCell>Duração</TableCell>
          <TableCell>Uso máximo</TableCell>
          <TableCell>Fim</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.id}>
            <TableCell>{s.project.name}</TableCell>
            <TableCell>{IDE_NAMES[s.ide]}</TableCell>
            <TableCell>
              {s.cpus} núcleos · {(s.memory_mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB
            </TableCell>
            <TableCell>{s.starts_at ? dateTime(s.starts_at) : '—'}</TableCell>
            <TableCell>{s.hours} h</TableCell>
            <TableCell>
              {s.usage
                ? `${(s.usage.max_memory_mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB · ${s.usage.avg_cpus.toLocaleString('pt-BR')} núcleos`
                : '—'}
              {s.oversized && <Chip size="small" color="warning" label="Pediu mais que o necessário" sx={{ ml: 1 }} />}
            </TableCell>
            <TableCell>{s.state === 'cancelled' ? 'cancelada' : (endReasons[s.end_reason ?? ''] ?? '—')}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
