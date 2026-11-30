import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useSearchParams } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { useApi } from '@/services/api'
import { type ProjectSummary, projectsApi } from '@/services/projects'
import { ProjectFiles } from './ProjectFiles'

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
  const { result, reload } = useLoad(() => projectsApi(api).me())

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
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'grid', gap: 2 }}>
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
        <ProjectFiles
          key={slug}
          slug={slug}
          path={path}
          onOpenFolder={(pasta) => go({ pasta })}
          onClosed={() => {
            setParams({})
            reload()
          }}
        />
      </Box>
    </Box>
  )
}
