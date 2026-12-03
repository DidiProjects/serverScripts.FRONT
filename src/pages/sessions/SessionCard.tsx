import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { errorText, queueReasons } from '@/i18n/messages'
import { useShell } from '@/remote/shell'
import { ApiError, useApi } from '@/services/api'
import { IDE_NAMES, type Session, sessionsApi } from '@/services/sessions'

function clock(iso: string): string {
  const at = new Date(iso)
  return at.getMinutes() ? at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : `${at.getHours()}h`
}

function day(iso: string, now: number): string {
  const at = new Date(iso)
  const today = new Date(now)
  const tomorrow = new Date(now + 24 * 3600 * 1000)
  if (at.toDateString() === today.toDateString()) return 'hoje'
  if (at.toDateString() === tomorrow.toDateString()) return 'amanhã'
  return at.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
}

function left(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000))
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`
}

function size(session: Session): string {
  return `${session.cpus} ${session.cpus === 1 ? 'núcleo' : 'núcleos'} · ${(session.memory_mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}

/** One open session, by its state (docs/TELAS.md section 3). `now` drives the countdowns. */
export function SessionCard({
  session,
  now,
  onChanged,
  actions,
}: {
  session: Session
  now: number
  onChanged: () => void
  /** Extra actions of the session's owner (more time, a smaller size: 3.5). */
  actions?: React.ReactNode
}) {
  const api = useApi()
  const shell = useShell()
  const mine = session.owner === shell.user.username
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ide = IDE_NAMES[session.ide]

  async function end() {
    setError(null)
    try {
      await sessionsApi(api).end(session.id)
      setEnding(false)
      onChanged()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  const waiting = ['preparing', 'queued', 'scheduled'].includes(session.state)
  const endLabel = waiting ? (session.state === 'queued' ? 'Desistir' : 'Cancelar') : 'Encerrar'

  return (
    <Card variant="outlined" aria-label={`Sessão em ${session.project.name}`}>
      <CardContent sx={{ display: 'grid', gap: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Typography variant="h2" sx={{ flex: 1 }}>
            {ide} · {session.project.name}
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            color={session.internet ? 'warning' : 'default'}
            label={session.internet ? 'Com internet' : 'Sem internet'}
          />
          <Typography variant="body2" color="text.secondary">
            {size(session)}
            {mine ? '' : ` · de ${session.owner}`}
          </Typography>
        </Box>
        <Status session={session} now={now} ide={ide} />
        {session.preparation && session.preparation.failed.length > 0 && (
          <Alert severity="warning">
            {session.preparation.failed.length}{' '}
            {session.preparation.failed.length === 1 ? 'pacote não foi instalado' : 'pacotes não foram instalados'}:{' '}
            {session.preparation.failed.map((f) => f.package).join(', ')}.
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {mine && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            {session.state === 'ready' && session.open_url && (
              <Button variant="contained" href={session.open_url} target="_blank" rel="noopener">
                Abrir o {ide}
              </Button>
            )}
            {actions}
            {session.state !== 'ending' &&
              (ending ? (
                <>
                  <Typography variant="body2">
                    {waiting ? `${endLabel}?` : 'Encerrar agora? O que não foi salvo se perde.'}
                  </Typography>
                  <Button color="error" onClick={() => void end()}>
                    {endLabel}
                  </Button>
                  <Button onClick={() => setEnding(false)}>Não</Button>
                </>
              ) : (
                <Button color="error" onClick={() => setEnding(true)}>
                  {endLabel}
                </Button>
              ))}
          </Box>
        )}
      </CardContent>
    </Card>
  )
}

function Status({ session, now, ide }: { session: Session; now: number; ide: string }) {
  switch (session.state) {
    case 'preparing': {
      const p = session.preparation
      const total = p?.total ?? 0
      const done = p?.installed ?? 0
      return (
        <div>
          <Typography>{total ? `Preparando pacotes: ${done} de ${total}` : 'Preparando pacotes'}</Typography>
          <LinearProgress
            variant={total ? 'determinate' : 'indeterminate'}
            value={total ? (done / total) * 100 : undefined}
            aria-label="Preparação dos pacotes"
          />
        </div>
      )
    }
    case 'queued': {
      const expected = session.queue?.expected_start
      const reason = session.queue?.reason ? queueReasons[session.queue.reason] : null
      return (
        <Typography>
          Na fila
          {expected ? `: previsão de começar ${day(expected, now)} por volta de ${clock(expected)}` : ''}
          {reason ? ` (${reason})` : ''}.
        </Typography>
      )
    }
    case 'scheduled': {
      const start = session.queue?.expected_start ?? session.starts_at
      return <Typography>{start ? `Começa ${day(start, now)} às ${clock(start)}, garantido.` : 'Horário garantido.'}</Typography>
    }
    case 'starting':
      return (
        <div>
          <Typography>Iniciando o {ide}…</Typography>
          <LinearProgress aria-label={`Iniciando o ${ide}`} />
        </div>
      )
    case 'ready': {
      if (session.idle && session.idle.minutes >= session.idle.warn_at && session.ends_at) {
        const endsAt = new Date(now + (session.idle.end_at - session.idle.minutes) * 60000).toISOString()
        return (
          <Alert severity="warning">
            Sem uso há {session.idle.minutes} min. Será encerrada às {clock(endsAt)} se continuar assim.
          </Alert>
        )
      }
      const total = session.hours * 3600 * 1000
      const remaining = session.ends_at ? new Date(session.ends_at).getTime() - now : 0
      return (
        <div>
          <Typography>
            {session.ends_at ? `Termina em ${left(session.ends_at, now)}, às ${clock(session.ends_at)}.` : 'Aberta.'} Continua
            ligada com a aba fechada.
          </Typography>
          <LinearProgress
            variant="determinate"
            value={total ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0}
            aria-label="Tempo restante"
          />
        </div>
      )
    }
    case 'ending':
      return <Typography>Encerrando…</Typography>
    default:
      return null
  }
}
