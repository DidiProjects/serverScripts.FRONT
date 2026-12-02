import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { useTheme } from '@mui/material/styles'
import Typography from '@mui/material/Typography'
import { Locale } from '@svar-ui/react-core'
import { Filemanager, type IApi, type IEntity, Material } from '@svar-ui/react-filemanager'
import { useCallback, useEffect, useInsertionEffect, useMemo, useRef, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { useShell } from '@/remote/shell'
import { useApi } from '@/services/api'
import { type ProjectDetail, projectsApi } from '@/services/projects'
import { IDE_NAMES, sessionsApi } from '@/services/sessions'
import { CloseProject } from './CloseProject'
import { connect, type FileOps, menuFor, oneClickBack } from './fileManager'
import { fileIcon } from './svar/icons'
import { PT_BR } from './svar/locale'
import { ensureSvarStyles } from './svar/styles'
import { UploadList } from './UploadList'
import { useUploads } from './useUploads'

const DAY = 24 * 60 * 60 * 1000
const WARN_DAYS = 7
// Stable: SVAR re-reads every prop that changes, and a new [] would empty the tree.
const NO_DATA: IEntity[] = []

function hour(iso: string): string {
  const at = new Date(iso)
  return at.getMinutes() ? at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : `${at.getHours()}h`
}

/** Another person's session holding the project: uploads go on, the rest waits (TELAS section 1). */
function LockBand({ project, mine }: { project: ProjectDetail; mine: boolean }) {
  const lock = project.lock
  if (!lock || mine) return null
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
      <Button variant="contained" href={open.open_url} target="_blank" rel="noopener">
        Voltar ao {IDE_NAMES[open.ide]}
      </Button>
    )
  }
  return (
    <Button variant="outlined" component={RouterLink} to={`../sessoes/nova?projeto=${encodeURIComponent(slug)}`}>
      Abrir num IDE
    </Button>
  )
}

/** The chosen project's folder in SVAR's file manager (INFRA docs/plano/UX-SERVIDOR.md, 2.3):
 * tree, cards or table, multi-select, upload by tus, rename, move and delete. Nothing opens,
 * previews, downloads or copies a file. */
export function ProjectFiles({ slug, onClosed, now }: { slug: string; onClosed: () => void; now?: number }) {
  const api = useApi()
  const shell = useShell()
  const theme = useTheme()
  const [error, setError] = useState<string | null>(null)
  // When the page opened: the retention band counts days from it (no clock read during render).
  const [openedAt] = useState(() => Date.now())
  const detail = useLoad(() => projectsApi(api).project(slug), [slug])
  const project = detail.result.state === 'ready' ? detail.result.data : null
  const locked = Boolean(project?.lock && project.lock.username !== shell.user.username)

  const lockedRef = useRef(locked)
  const refreshRef = useRef<((id: string) => Promise<void>) | null>(null)
  const reloadProject = detail.reload
  useEffect(() => {
    lockedRef.current = locked
  }, [locked])

  const uploaded = useCallback(
    (folder: string) => {
      void refreshRef.current?.(folder ? `/${folder}` : '/')
      reloadProject()
    },
    [reloadProject],
  )
  const uploads = useUploads(slug, uploaded)
  const startUpload = uploads.add

  useInsertionEffect(() => ensureSvarStyles(), [])

  const [back] = useState(oneClickBack)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => back.attach(frame.current!), [back])

  const init = useCallback(
    (fm: IApi) => {
      const files = projectsApi(api)
      const ops: FileOps = {
        list: (path) => files.files(slug, path),
        mkdir: (path) => files.mkdir(slug, path),
        rename: (path, name) => files.rename(slug, path, name),
        move: (paths, to) => files.move(slug, paths, to),
        remove: async (paths) => {
          await files.remove(slug, paths)
          reloadProject()
        },
        upload: (list, folder) => startUpload(list, folder),
        locked: () => lockedRef.current,
        onError: setError,
      }
      refreshRef.current = connect(fm, ops)
      back.connect(fm)
    },
    [api, slug, startUpload, reloadProject, back],
  )

  const menuOptions = useMemo(() => menuFor(locked), [locked])
  const used = project?.disk.used
  const quota = project?.disk.quota
  const drive = useMemo(() => (used !== undefined && quota ? { used, total: quota } : undefined), [used, quota])

  if (detail.result.state === 'error') return <Alert severity="error">{detail.result.error.message}</Alert>

  return (
    <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
      {project && <LockBand project={project} mine={!locked} />}
      {project && <RetentionBand project={project} now={now ?? openedAt} />}
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 220 }}>
          Para ver o conteúdo de um arquivo, abra o projeto numa sessão de IDE.
        </Typography>
        <SessionButton slug={slug} />
      </Box>
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      <UploadList rows={uploads.rows} onPause={uploads.pause} onResume={uploads.resume} onCancel={uploads.cancel} />
      <Box
        ref={frame}
        aria-label="Arquivos do projeto"
        role="region"
        sx={{
          height: { xs: '70vh', md: 'calc(100vh - 300px)' },
          minHeight: 440,
          border: 1,
          borderColor: 'divider',
          borderRadius: '12px',
          overflow: 'hidden',
          '& .wx-material-theme': {
            height: '100%',
            '--wx-font-family': theme.typography.fontFamily,
            '--wx-color-primary': theme.palette.primary.main,
            '--wx-color-primary-selected': theme.palette.action.selected,
            '--wx-color-font': theme.palette.text.primary,
            '--wx-background': theme.palette.background.paper,
            colorScheme: theme.palette.mode,
          },
        }}
      >
        <Locale words={PT_BR}>
          <Material fonts={false}>
            <Filemanager
              data={NO_DATA}
              mode="table"
              drive={drive}
              menuOptions={menuOptions}
              icons={fileIcon}
              init={init}
            />
          </Material>
        </Locale>
      </Box>
      {project && <CloseProject project={project} onClosed={onClosed} />}
    </Box>
  )
}
