import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { useShell } from '@/remote/shell'
import { useApi } from '@/services/api'
import { type ProjectDetail, projectsApi } from '@/services/projects'
import { CloseProject } from './CloseProject'
import { FileTable } from './FileTable'
import { PathCrumbs } from './PathCrumbs'
import { ProjectPanel } from './ProjectPanel'
import { UploadArea } from './UploadArea'

const DAY = 24 * 60 * 60 * 1000
const WARN_DAYS = 7

function hour(iso: string): string {
  const at = new Date(iso)
  return at.getMinutes() ? at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : `${at.getHours()}h`
}

/** Another person's session holding the project: uploads go on, the rest waits (TELAS section 1). */
function LockBand({ project }: { project: ProjectDetail }) {
  const shell = useShell()
  const lock = project.lock
  if (!lock || lock.username === shell.user.username) return null
  return (
    <Alert severity="info">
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
    <Alert severity="warning">
      Este projeto será apagado em {Math.max(days, 0)} {days === 1 ? 'dia' : 'dias'} por falta de uso. Abrir uma sessão
      nele renova o prazo.
    </Alert>
  )
}

/** Everything about the chosen project: bands, the folder, uploads, the card and closing it. */
export function ProjectFiles({
  slug,
  path,
  onOpenFolder,
  onClosed,
  now,
}: {
  slug: string
  path: string
  onOpenFolder: (path: string) => void
  onClosed: () => void
  now?: number
}) {
  const api = useApi()
  const shell = useShell()
  const [version, setVersion] = useState(0)
  // When the page opened: the retention band counts days from it (no clock read during render).
  const [openedAt] = useState(() => Date.now())
  const { result, reload } = useLoad(() => projectsApi(api).project(slug), [slug])

  if (result.state === 'error') return <Alert severity="error">{result.error.message}</Alert>
  const project = result.state === 'ready' ? result.data : null
  const locked = Boolean(project?.lock && project.lock.username !== shell.user.username)
  const refresh = () => {
    setVersion((v) => v + 1)
    reload()
  }

  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 320px' } }}>
      <Box sx={{ minWidth: 0, display: 'grid', gap: 2, alignContent: 'start' }}>
        {project && <LockBand project={project} />}
        {project && <RetentionBand project={project} now={now ?? openedAt} />}
        <PathCrumbs path={path} onOpen={onOpenFolder} />
        <UploadArea key={slug} slug={slug} folder={path} onDone={refresh}>
          <FileTable slug={slug} path={path} version={version} locked={locked} onOpenFolder={onOpenFolder} />
        </UploadArea>
        {project && <CloseProject project={project} onClosed={onClosed} />}
      </Box>
      <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
        {project ? <ProjectPanel project={project} /> : <Skeleton variant="rounded" height={180} />}
        <Typography variant="body2" color="text.secondary">
          Para ver o conteúdo de um arquivo, abra o projeto numa sessão de IDE.
        </Typography>
      </Box>
    </Box>
  )
}
