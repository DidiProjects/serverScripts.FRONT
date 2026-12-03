import CreateNewFolderOutlined from '@mui/icons-material/CreateNewFolderOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { useApi } from '@/services/api'
import { type ProjectSummary, projectsApi } from '@/services/projects'
import { Invitations } from './Invitations'
import { NewProjectDialog } from './ProjectDialogs'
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
  const [creating, setCreating] = useState(false)

  if (result.state === 'loading') return <Skeleton variant="rounded" height={48} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  const { projects } = result.data
  const open = (project: string) => {
    remember(project)
    setParams({ projeto: project })
    reload()
  }
  const inbox = <Invitations onJoined={open} />
  const newProject = creating && (
    <NewProjectDialog
      onClose={() => setCreating(false)}
      onCreated={(created) => {
        setCreating(false)
        open(created)
      }}
    />
  )
  if (projects.length === 0) {
    return (
      <Box>
        {inbox}
        <Box sx={{ display: 'grid', placeItems: 'center', textAlign: 'center', gap: 2, py: 10, px: 2 }}>
          <Typography variant="h6">Você ainda não tem projetos</Typography>
          <Typography color="text.secondary">
            Crie um para guardar arquivos e abrir sessões, ou aceite um convite para entrar no projeto de outra pessoa.
          </Typography>
          <Button variant="contained" startIcon={<CreateNewFolderOutlined />} onClick={() => setCreating(true)}>
            Criar projeto
          </Button>
          {newProject}
        </Box>
      </Box>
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
    <>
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
        onNewProject={() => setCreating(true)}
        inbox={inbox}
      />
      {newProject}
    </>
  )
}
