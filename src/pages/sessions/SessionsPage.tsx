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
import jupyter from '@/assets/img/jupyter.png?inline'
import rstudio from '@/assets/img/rstudio.png?inline'
import terminal from '@/assets/img/terminal.png?inline'
import vscode from '@/assets/img/vscode.png?inline'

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

/** The IDE's picture on its card. Inlined: a remote's asset URL would resolve against the shell's
 * origin. */
const PICTURES: Record<IdeOption['id'], string> = { jupyter, rstudio, vscode, terminal }

// Not 'ending': the notice came back while a session was being ended (production, 2026-12-03).
const ON_ITS_WAY = new Set(['scheduled', 'preparing', 'queued', 'starting'])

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
  const waiting = created !== undefined && items.some((s) => s.id === created && ON_ITS_WAY.has(s.state))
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
  return (
    <Card
      variant="outlined"
      aria-label={ide.name}
      sx={{ display: 'flex', flexDirection: 'column', borderStyle: ide.available ? 'solid' : 'dashed', position: 'relative' }}
    >
      {!ide.available && (
        <Chip size="small" color="secondary" variant="outlined" label="Em breve" sx={{ position: 'absolute', top: 12, right: 12 }} />
      )}
      <CardContent sx={{ display: 'grid', gap: 1.5, flex: 1, alignContent: 'start' }}>
        {/* A fixed height keeps the names in line across cards. */}
        <Box
          sx={{
            height: 136,
            borderRadius: '12px',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 2,
          }}
        >
          <Box
            component="img"
            src={PICTURES[ide.id]}
            alt=""
            sx={{ width: '100%', height: '100%', objectFit: 'contain', opacity: ide.available ? 1 : 0.5 }}
          />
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
