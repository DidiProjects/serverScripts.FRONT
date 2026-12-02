import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActions from '@mui/material/CardActions'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useEffect } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'
import { useEvents, useEventsHealthy } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { useNow } from '@/hooks/useNow'
import { useApi } from '@/services/api'
import { type IdeOption, sessionsApi } from '@/services/sessions'
import { SessionActions } from './SessionActions'
import { SessionCard } from './SessionCard'
import { SessionTabs } from './SessionTabs'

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

/** What each IDE is for, in a line. */
const OFFERS: Record<IdeOption['id'], string> = {
  jupyter: 'Notebooks em Python, com o ambiente do projeto e terminal.',
  rstudio: 'R com a biblioteca do projeto, scripts e relatórios.',
  vscode: 'Editor completo para scripts em qualquer linguagem.',
  terminal: 'Só a linha de comando, para scripts longos: fechar a aba não para o que está rodando.',
}

/** The IDE's mark on its card: two letters on its own colour. */
const MARKS: Record<IdeOption['id'], { text: string; bg: string; fg: string }> = {
  jupyter: { text: 'Jp', bg: '#fff1e0', fg: '#b45309' },
  rstudio: { text: 'R', bg: '#e6f0ff', fg: '#2c4bd8' },
  vscode: { text: 'VS', bg: '#e2f3ff', fg: '#0b6fb0' },
  terminal: { text: '>_', bg: '#141a4a', fg: '#6ef0b8' },
}

/** Sessões › Iniciar (docs/TELAS.md section 3): the open sessions, then one card per IDE. */
export default function SessionsPage() {
  const api = useApi()
  const now = useNow()
  const active = useLoad(() => sessionsApi(api).list('active'))
  const ides = useLoad(() => sessionsApi(api).ides())
  const healthy = useEventsHealthy()
  const created = (useLocation().state as { created?: string } | null)?.created
  // The notice stays only while the session just asked for is on its way: once it is ready, its card
  // has the button that opens it.
  const items = active.result.state === 'ready' ? active.result.data.items : []
  const waiting = created !== undefined && items.some((s) => s.id === created && s.state !== 'ready')
  const reload = active.reload

  useEvents(LIVE_TYPES, reload)
  // The stream down for 30 s: poll until it is back (docs/ARQUITETURA.md section 4).
  useEffect(() => {
    if (healthy) return
    const timer = setInterval(reload, POLL_MS)
    return () => clearInterval(timer)
  }, [healthy, reload])

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 3 }}>
      <SessionTabs current="iniciar" />
      {waiting && (
        <Alert severity="info">Sessão pedida. O botão para abrir aparece no cartão dela assim que estiver pronta.</Alert>
      )}

      <Box component="section" aria-label="Abertas agora" sx={{ display: 'grid', gap: 1.5 }}>
        <Typography variant="overline" color="text.secondary" component="h2" sx={{ fontWeight: 800 }}>
          Abertas agora
        </Typography>
        {active.result.state === 'loading' && <Skeleton variant="rounded" height={120} />}
        {active.result.state === 'error' && <Alert severity="error">{active.result.error.message}</Alert>}
        {active.result.state === 'ready' &&
          (items.length === 0 ? (
            <Typography color="text.secondary">Nenhuma sessão aberta, na fila ou marcada.</Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              {items.map((session) => (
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
      </Box>

      <Box component="section" aria-label="Nova sessão" sx={{ display: 'grid', gap: 1.5 }}>
        <Typography variant="overline" color="text.secondary" component="h2" sx={{ fontWeight: 800 }}>
          Nova sessão
        </Typography>
        {ides.result.state === 'loading' && <Skeleton variant="rounded" height={180} />}
        {ides.result.state === 'error' && <Alert severity="error">{ides.result.error.message}</Alert>}
        {ides.result.state === 'ready' && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {ides.result.data.map((ide) => (
              <IdeCard key={ide.id} ide={ide} />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  )
}

function IdeCard({ ide }: { ide: IdeOption }) {
  const mark = MARKS[ide.id]
  return (
    <Card
      variant="outlined"
      aria-label={ide.name}
      sx={{ display: 'flex', flexDirection: 'column', borderStyle: ide.available ? 'solid' : 'dashed' }}
    >
      <CardContent sx={{ display: 'grid', gap: 1.5, flex: 1, alignContent: 'start' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 52,
              height: 52,
              borderRadius: '14px',
              bgcolor: mark.bg,
              color: mark.fg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 18,
              fontFamily: ide.id === 'terminal' ? 'monospace' : undefined,
            }}
          >
            {mark.text}
          </Box>
          {!ide.available && <Chip size="small" color="secondary" variant="outlined" label="Em breve" />}
        </Box>
        <Typography variant="h3" component="h3" sx={{ fontSize: 19, fontWeight: 800 }}>
          {ide.name}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {OFFERS[ide.id]}
        </Typography>
      </CardContent>
      <CardActions sx={{ px: 2, pb: 2 }}>
        {ide.available ? (
          <Button fullWidth variant="contained" component={RouterLink} to={`nova?ide=${ide.id}`}>
            Iniciar
          </Button>
        ) : (
          <Button fullWidth disabled>
            Em breve
          </Button>
        )}
      </CardActions>
    </Card>
  )
}
