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
import { dateTime } from '@/i18n/format'
import { endReasons } from '@/i18n/messages'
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

function gb(mb: number): string {
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}

function minutesOfSession(s: Session): number {
  return s.duration ? minutesOf(s.duration) : Math.round(s.hours * 60)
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
        sx={{ height: 6, borderRadius: '999px' }}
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
  const [project, setProject] = useState('')
  const [days, setDays] = useState(30)
  const me = useLoad(() => projectsApi(api).me())
  const since = dayjs().subtract(days, 'day').startOf('day').format()
  const past = useLoad(() => sessionsApi(api).list('past', { project: project || undefined, from: since }), [project, since])
  const projects = me.result.state === 'ready' ? me.result.data.projects : []
  const items = past.result.state === 'ready' ? past.result.data.items : []
  const total = items.reduce((sum, s) => sum + (s.starts_at ? minutesOfSession(s) : 0), 0)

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
                    <TableCell>{IDE_NAMES[s.ide]}</TableCell>
                    <TableCell>{s.project.name}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {s.cpus} núcleos · {gb(s.memory_mb)}
                    </TableCell>
                    <TableCell>
                      {s.usage ? (
                        <Box sx={{ display: 'grid', gap: 0.5 }}>
                          <UsageBar label="memória" value={s.usage.max_memory_mb} asked={s.memory_mb} text={gb(s.usage.max_memory_mb)} />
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
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{durationText(minutesOfSession(s))}</TableCell>
                    <TableCell>{s.state === 'cancelled' ? 'cancelada' : (endReasons[s.end_reason ?? ''] ?? '—')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        ))}
    </Box>
  )
}
