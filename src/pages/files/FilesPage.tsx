import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { useApi } from '@/services/api'
import { type ProjectSummary, projectsApi } from '@/services/projects'
import { FileTable } from './FileTable'
import { PathCrumbs } from './PathCrumbs'
import { ProjectPanel } from './ProjectPanel'
import { UploadArea } from './UploadArea'

const LAST_PROJECT = 'scripts.lastProject'

function remembered(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT)
  } catch {
    return null
  }
}

function remember(slug: string) {
  try {
    localStorage.setItem(LAST_PROJECT, slug)
  } catch {
    // A browser without storage only forgets the choice.
  }
}

function chosen(projects: ProjectSummary[], asked: string | null): string {
  const slugs = projects.map((p) => p.slug)
  for (const candidate of [asked, remembered()]) {
    if (candidate && slugs.includes(candidate)) return candidate
  }
  return slugs[0]
}

/** Arquivos (docs/TELAS.md, section 1): the project's folder, organised with no queue. Files are
 * never opened, previewed or downloaded here. */
export default function FilesPage() {
  const api = useApi()
  const [params, setParams] = useSearchParams()
  const { result } = useLoad(() => projectsApi(api).me())
  const [version, setVersion] = useState(0)

  if (result.state === 'loading') return <Skeleton variant="rounded" height={48} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  const { projects } = result.data
  if (projects.length === 0) {
    return (
      <Typography sx={{ p: 3 }} color="text.secondary">
        Você ainda não participa de nenhum projeto. Peça ao admin para incluir você em um.
      </Typography>
    )
  }

  const slug = chosen(projects, params.get('projeto'))
  const path = params.get('pasta') ?? ''
  const go = (next: { projeto?: string; pasta?: string }) => {
    const project = next.projeto ?? slug
    remember(project)
    const query: Record<string, string> = { projeto: project }
    const folder = next.projeto && next.projeto !== slug ? '' : (next.pasta ?? path)
    if (folder) query.pasta = folder
    setParams(query)
  }

  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 320px' } }}>
      <Box sx={{ minWidth: 0, display: 'grid', gap: 2, alignContent: 'start' }}>
        <Typography variant="h1">Arquivos</Typography>
        <TextField
          select
          label="Projeto"
          value={slug}
          onChange={(event) => go({ projeto: event.target.value })}
          sx={{ maxWidth: 420 }}
        >
          {projects.map((project) => (
            <MenuItem key={project.slug} value={project.slug}>
              {project.name}
            </MenuItem>
          ))}
        </TextField>
        <PathCrumbs path={path} onOpen={(pasta) => go({ pasta })} />
        <UploadArea key={slug} slug={slug} folder={path} onDone={() => setVersion((v) => v + 1)}>
          <FileTable slug={slug} path={path} version={version} onOpenFolder={(pasta) => go({ pasta })} />
        </UploadArea>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
        <ProjectPanel slug={slug} />
        <Typography variant="body2" color="text.secondary">
          Para ver o conteúdo de um arquivo, abra o projeto numa sessão de IDE.
        </Typography>
      </Box>
    </Box>
  )
}
