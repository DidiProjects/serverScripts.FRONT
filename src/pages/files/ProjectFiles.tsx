import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import PersonAddAlt from '@mui/icons-material/PersonAddAlt'
import { type ReactNode, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { useEvents } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { useShell } from '@/remote/shell'
import { useApi } from '@/services/api'
import { type ProjectDetail, type ProjectSummary, projectsApi, type UsageChanged } from '@/services/projects'
import { IDE_NAMES, sessionsApi } from '@/services/sessions'
import { CloseProject } from './CloseProject'
import { Drive } from './drive/Drive'
import { ShareDialog } from './ProjectDialogs'

const DAY = 24 * 60 * 60 * 1000
const WARN_DAYS = 7

function hour(iso: string): string {
  const at = new Date(iso)
  return at.getMinutes() ? at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : `${at.getHours()}h`
}

/** Another person's session holding the project: uploads go on, the rest waits (TELAS section 1). */
function LockBand({ project, mine }: { project: ProjectDetail; mine: boolean }) {
  const lock = project.lock
  if (!lock || mine) return null
  return (
    <Alert severity="info" sx={{ mx: { xs: 1, sm: 2 }, mb: 1 }}>
      {lock.by} está com uma sessão neste projeto até {hour(lock.until)}. Você pode enviar arquivos; renomear, mover e
      apagar voltam quando a sessão terminar.
    </Alert>
  )
}

/** Seven days or fewer before retention closes the project. The API renews the date when a session
 * opens or ends (not on uploads), so that is what the band says. */
function RetentionBand({ project, now }: { project: ProjectDetail; now: number }) {
  const days = Math.ceil((new Date(project.expires_at).getTime() - now) / DAY)
  if (days > WARN_DAYS) return null
  return (
    <Alert severity="warning" sx={{ mx: { xs: 1, sm: 2 }, mb: 1 }}>
      Este projeto será apagado em {Math.max(days, 0)} {days === 1 ? 'dia' : 'dias'} por falta de uso. Abrir uma sessão
      nele renova o prazo.
    </Alert>
  )
}

/** Back to the person's open IDE on this project, or to a new session on it. */
function SessionButton({ slug }: { slug: string }) {
  const api = useApi()
  const shell = useShell()
  const active = useLoad(() => sessionsApi(api).list('active'), [slug])
  const open =
    active.result.state === 'ready'
      ? active.result.data.items.find(
          (s) => s.project.slug === slug && s.owner === shell.user.username && s.state === 'ready' && s.open_url,
        )
      : undefined
  if (open?.open_url) {
    return (
      <Button variant="contained" href={open.open_url} target="_blank" rel="noopener" sx={{ borderRadius: '999px' }}>
        Voltar ao {IDE_NAMES[open.ide]}
      </Button>
    )
  }
  return (
    <Button
      variant="outlined"
      component={RouterLink}
      to={`../sessoes/nova?projeto=${encodeURIComponent(slug)}`}
      sx={{ borderRadius: '999px', whiteSpace: 'nowrap' }}
    >
      Abrir num IDE
    </Button>
  )
}

/** The chosen project in the Drive-like explorer, with what surrounds it: the bands, the way to an
 * IDE and closing the project. */
export function ProjectFiles({
  projects,
  slug,
  path,
  onPath,
  onProject,
  onClosed,
  onNewProject,
  inbox,
  now,
}: {
  projects: ProjectSummary[]
  slug: string
  path: string
  onPath: (path: string) => void
  onProject: (slug: string) => void
  /** The project is gone for this person: closed, or they left it. */
  onClosed: () => void
  onNewProject?: () => void
  /** The person's open invitations, shown above the bands. */
  inbox?: ReactNode
  now?: number
}) {
  const api = useApi()
  const shell = useShell()
  // When the page opened: the retention band counts days from it (no clock read during render).
  const [openedAt] = useState(() => Date.now())
  const detail = useLoad(() => projectsApi(api).project(slug), [slug])
  const project = detail.result.state === 'ready' ? detail.result.data : null
  // What a session writes reaches the bar without a reload: the worker measures every minute.
  useEvents(['project.usage_changed'], (event) => {
    const usage = event.data as UsageChanged
    if (project && usage.project === slug) detail.set({ ...project, disk: { used: usage.used, quota: usage.quota } })
  })
  const mine = !project?.lock || project.lock.username === shell.user.username
  const [sharing, setSharing] = useState(false)

  if (detail.result.state === 'error') return <Alert severity="error">{detail.result.error.message}</Alert>

  return (
    <>
      <Drive
        projects={projects}
        slug={slug}
        project={project}
        path={path}
        onPath={onPath}
        onProject={onProject}
        onProjectChanged={detail.reload}
        onNewProject={onNewProject}
        sessionButton={
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<PersonAddAlt />}
              disabled={!project}
              onClick={() => setSharing(true)}
              sx={{ borderRadius: '999px', whiteSpace: 'nowrap' }}
            >
              Compartilhar
            </Button>
            <SessionButton slug={slug} />
          </Box>
        }
        bands={
          project && (
            <>
              {inbox}
              <LockBand project={project} mine={mine} />
              <RetentionBand project={project} now={now ?? openedAt} />
            </>
          )
        }
        footer={
          project && (
            <Box sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
              <CloseProject project={project} onClosed={onClosed} />
            </Box>
          )
        }
      />
      {sharing && project && (
        <ShareDialog
          project={project}
          onChanged={() => {
            setSharing(false)
            detail.reload()
          }}
          onLeft={() => {
            setSharing(false)
            onClosed()
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  )
}
