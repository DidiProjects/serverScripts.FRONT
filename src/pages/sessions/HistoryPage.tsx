import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import LinearProgress from '@mui/material/LinearProgress'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import dayjs from 'dayjs'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { endReasons } from '@/i18n/messages'
import { useShell } from '@/remote/shell'
import { useApi } from '@/services/api'
import { durationText, minutesOf } from '@/services/duration'
import { projectsApi } from '@/services/projects'
import { IDE_NAMES, type Session, sessionsApi } from '@/services/sessions'
import { SessionTabs } from './SessionTabs'

const PERIODS = [
  { days: 7, label: 'Últimos 7 dias' },
  { days: 30, label: 'Últimos 30 dias' },
  { days: 90, label: 'Últimos 90 dias' },
]

// MB below a gigabyte: a short session's peak read "0 GB" (production, 2026-12-03).
function memory(mb: number): string {
  return bytes(mb * 1024 * 1024)
}

function askedMinutes(s: Session): number {
  return s.duration ? minutesOf(s.duration) : Math.round(s.hours * 60)
}

/** The time it really ran: from its start to when it ended, which an early end makes shorter than
 * what was asked (the history showed "4 h" for a 20-minute session). */
function usedMinutes(s: Session): number {
  const end = s.ended_at ?? s.ends_at
  if (!s.starts_at || !end) return 0
  return Math.max(0, Math.round((Date.parse(end) - Date.parse(s.starts_at)) / 60_000))
}

/** A share of what was asked, as a bar with its number beside it. */
function UsageBar({ label, value, asked, text }: { label: string; value: number; asked: number; text: string }) {
  const share = asked > 0 ? Math.min(100, (value / asked) * 100) : 0
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '64px minmax(60px, 1fr) 56px', gap: 1, alignItems: 'center' }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <LinearProgress
        variant="determinate"
        value={share}
        color={share > 85 ? 'warning' : 'primary'}
        aria-label={`${label}: ${Math.round(share)}% do pedido`}
        sx={{ height: 6, borderRadius: '999px', bgcolor: 'action.selected' }}
      />
      <Typography variant="caption" sx={{ textAlign: 'right' }}>
        {text}
      </Typography>
    </Box>
  )
}

/** Sessões › Histórico: what ended, with its real use against what was asked. */
export default function HistoryPage() {
  const api = useApi()
  const shell = useShell()
  const [project, setProject] = useState('')
  const [days, setDays] = useState(30)
  const me = useLoad(() => projectsApi(api).me())
  const since = dayjs().subtract(days, 'day').startOf('day').format()
  const past = useLoad(() => sessionsApi(api).list('past', { project: project || undefined, from: since }), [project, since])
  const projects = me.result.state === 'ready' ? me.result.data.projects : []
  const items = past.result.state === 'ready' ? past.result.data.items : []
  const total = items.reduce((sum, s) => sum + usedMinutes(s), 0)
  const me_ = shell.user.username
  const ended = (s: Session) => {
    if (s.state === 'cancelled') return 'cancelada'
    if (s.end_reason === 'user') return s.owner === me_ ? 'você encerrou' : `${s.owner} encerrou`
    return endReasons[s.end_reason ?? ''] ?? '—'
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 2 }}>
      <SessionTabs current="historico" />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        <TextField select size="small" label="Projeto" value={project} onChange={(e) => setProject(e.target.value)} sx={{ minWidth: 220 }}>
          <MenuItem value="">Todos</MenuItem>
          {projects.map((p) => (
            <MenuItem key={p.slug} value={p.slug}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))} sx={{ minWidth: 180 }}>
          {PERIODS.map((p) => (
            <MenuItem key={p.days} value={p.days}>
              {p.label}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ flex: 1 }} />
        {past.result.state === 'ready' && items.length > 0 && (
          <Typography color="text.secondary">
            <strong>{durationText(total)}</strong> de sessão no período
          </Typography>
        )}
      </Box>
      {past.result.state === 'loading' && <Skeleton variant="rounded" height={240} />}
      {past.result.state === 'error' && <Alert severity="error">{past.result.error.message}</Alert>}
      {past.result.state === 'ready' &&
        (items.length === 0 ? (
          <Typography color="text.secondary">Nenhuma sessão encerrada nesse período.</Typography>
        ) : (
          <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
            <Table aria-label="Histórico" sx={{ minWidth: 820 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Quando</TableCell>
                  <TableCell>Quem</TableCell>
                  <TableCell>IDE</TableCell>
                  <TableCell>Projeto</TableCell>
                  <TableCell>Pedido</TableCell>
                  <TableCell sx={{ minWidth: 220 }}>Usado</TableCell>
                  <TableCell>Duração</TableCell>
                  <TableCell>Fim</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{s.starts_at ? dateTime(s.starts_at) : '—'}</TableCell>
                    <TableCell>{s.owner === me_ ? 'você' : s.owner}</TableCell>
                    <TableCell>{IDE_NAMES[s.ide]}</TableCell>
                    <TableCell>{s.project.name}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {s.cpus} núcleos · {memory(s.memory_mb)}
                    </TableCell>
                    <TableCell>
                      {s.usage ? (
                        <Box sx={{ display: 'grid', gap: 0.5 }}>
                          <UsageBar label="memória" value={s.usage.max_memory_mb} asked={s.memory_mb} text={memory(s.usage.max_memory_mb)} />
                          <UsageBar
                            label="núcleos"
                            value={s.usage.avg_cpus}
                            asked={s.cpus}
                            text={s.usage.avg_cpus.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}
                          />
                          {s.oversized && (
                            <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 700 }}>
                              Pediu mais que o necessário
                            </Typography>
                          )}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          {s.starts_at ? 'chega em alguns minutos' : '—'}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {s.starts_at ? durationText(usedMinutes(s)) : '—'}
                      <Typography component="span" variant="caption" color="text.secondary">
                        {' '}de {durationText(askedMinutes(s))}
                      </Typography>
                    </TableCell>
                    <TableCell>{ended(s)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        ))}
    </Box>
  )
}
