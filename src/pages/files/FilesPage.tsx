import Alert from '@mui/material/Alert'
import Skeleton from '@mui/material/Skeleton'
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

/** Arquivos (docs/TELAS.md, section 1): the projects' folders in a Drive-like explorer, organised
 * with no queue. Files are never opened, previewed or downloaded here. */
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
  // Each folder is an entry in the browser's history, so Back goes up, as in Drive.
  const go = (project: string, folder: string) => {
    remember(project)
    const query: Record<string, string> = { projeto: project }
    if (folder) query.pasta = folder
    setParams(query)
  }

  return (
    <ProjectFiles
      key={slug}
      projects={projects}
      slug={slug}
      path={path}
      onPath={(folder) => go(slug, folder)}
      onProject={(project) => go(project, '')}
      onClosed={() => {
        setParams({})
        reload()
      }}
    />
  )
}
