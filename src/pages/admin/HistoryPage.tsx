import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import dayjs from 'dayjs'
import { useState } from 'react'
import { ADMIN_LIVE, useLive } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { dateTime } from '@/i18n/format'
import { endReasons, errorText } from '@/i18n/messages'
import { adminApi, type HistoryEntry, type HistoryKind } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'
import { durationText, minutesOf } from '@/services/duration'
import { IDE_NAMES, type Ide } from '@/services/sessions'

const KINDS: { value: HistoryKind; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'person', label: 'Pessoas' },
  { value: 'service', label: 'Serviços externos' },
]

const PERIODS = [7, 30, 90]

const SERVICE_ENDS: Record<string, string> = {
  client: 'o serviço encerrou',
  idle: 'ficou sem uso',
  period: 'o tempo pedido acabou',
  failed: 'houve uma falha na plataforma',
  admin: 'o administrador encerrou',
}

const BATCH_STATES: Record<string, string> = {
  queued: 'na fila',
  running: 'rodando',
  done: 'concluído',
  partial: 'concluído em parte',
  failed: 'falhou',
  cancelled: 'cancelado',
}

function gb(mb: number): string {
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}

function what(entry: HistoryEntry): string {
  if (entry.what === 'session') return `${IDE_NAMES[entry.ide as Ide] ?? entry.ide} · ${entry.project}`
  if (entry.what === 'service_session') return `Sessão de serviço · ${entry.service}`
  if (entry.what === 'llm_batch') return `Lote de IA · ${entry.items_done ?? 0} de ${entry.items_total ?? 0} itens`
  return `Reserva · ${entry.cpus} núcleos`
}

function end(entry: HistoryEntry): string {
  if (entry.what === 'session') return endReasons[entry.end_reason ?? ''] ?? '—'
  if (entry.what === 'service_session') return SERVICE_ENDS[entry.end_reason ?? ''] ?? '—'
  if (entry.what === 'llm_batch') return BATCH_STATES[entry.state] ?? entry.state
  return entry.state === 'active' ? 'ativa' : entry.state === 'cancelled' ? 'cancelada' : entry.state
}

/** Admin › Histórico: what people and services ran (sessions, service sessions, AI batches,
 * reservations). Live. */
export default function HistoryPage() {
  const api = useApi()
  const [kind, setKind] = useState<HistoryKind>('all')
  const [days, setDays] = useState(30)
  const [error, setError] = useState<string | null>(null)
  const since = dayjs().subtract(days, 'day').startOf('day').format()
  const history = useLoad(() => adminApi(api).history(kind, since), [kind, since])
  useLive(ADMIN_LIVE, history.reload)

  async function cancel(id: string) {
    setError(null)
    try {
      await adminApi(api).cancelBatch(id)
      history.reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Histórico de uso</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={kind}
          onChange={(_, value: HistoryKind | null) => value && setKind(value)}
          aria-label="Quem pediu"
          sx={{ flexWrap: 'wrap' }}
        >
          {KINDS.map((k) => (
            <ToggleButton key={k.value} value={k.value}>
              {k.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <TextField select size="small" label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))} sx={{ minWidth: 180 }}>
          {PERIODS.map((d) => (
            <MenuItem key={d} value={d}>
              Últimos {d} dias
            </MenuItem>
          ))}
        </TextField>
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      {history.result.state === 'loading' && <Skeleton variant="rounded" height={240} />}
      {history.result.state === 'error' && <Alert severity="error">{history.result.error.message}</Alert>}
      {history.result.state === 'ready' &&
        (history.result.data.length === 0 ? (
          <Typography color="text.secondary">Nada nesse período.</Typography>
        ) : (
          <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
            <Table aria-label="Histórico de uso" sx={{ minWidth: 860 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Quando</TableCell>
                  <TableCell>Quem</TableCell>
                  <TableCell>O quê</TableCell>
                  <TableCell>Pedido</TableCell>
                  <TableCell>Duração</TableCell>
                  <TableCell>Fim</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {history.result.data.map((entry) => (
                  <TableRow key={`${entry.what}-${entry.id}`}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{dateTime(entry.at)}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Chip
                          size="small"
                          label={entry.kind === 'service' ? 'Serviço' : 'Pessoa'}
                          color={entry.kind === 'service' ? 'secondary' : 'primary'}
                          variant="outlined"
                        />
                        {entry.who}
                      </Box>
                    </TableCell>
                    <TableCell>{what(entry)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {entry.gpus ? `${entry.gpus} GPU · ` : ''}
                      {entry.cpus !== null ? `${entry.cpus} núcleos` : '—'}
                      {entry.memory_mb !== null ? ` · ${gb(entry.memory_mb)}` : ''}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{entry.duration ? durationText(minutesOf(entry.duration)) : '—'}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        {end(entry)}
                        {entry.what === 'llm_batch' && (entry.state === 'queued' || entry.state === 'running') && (
                          <Button size="small" color="error" onClick={() => void cancel(entry.id)}>
                            Cancelar
                          </Button>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        ))}
    </Box>
  )
}
