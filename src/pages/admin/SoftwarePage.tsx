import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Link from '@mui/material/Link'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { PackageList } from '@/pages/sessions/PackageList'
import { adminApi } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'

type Runtime = 'r' | 'python' | 'node'
const RUNTIMES: Runtime[] = ['r', 'python', 'node']
const IDES: Record<string, string> = {
  rstudio: 'RStudio',
  jupyter: 'JupyterLab',
  vscode: 'VS Code',
  terminal: 'Terminal',
}

/** Software e internet (docs/TELAS.md section 11): the IDE images, the default package lists, and
 * the projects with internet. Packages always come from the internal mirrors (decision 12.24). */
export default function SoftwarePage() {
  const api = useApi()
  const admin = adminApi(api)
  const images = useLoad(() => admin.images())
  const defaults = useLoad(() => admin.packageDefaults())
  const projects = useLoad(() => admin.projects())

  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3 }}>
      <Typography variant="h1">Software e internet</Typography>
      <Card variant="outlined" aria-label="Imagens dos IDEs">
        <CardContent sx={{ display: 'grid', gap: 0.5 }}>
          <Typography variant="h2">Imagens dos IDEs</Typography>
          {images.result.state === 'ready' &&
            (images.result.data.length === 0 ? (
              <Typography color="text.secondary">A plataforma não informou as imagens.</Typography>
            ) : (
              images.result.data.map((image) => (
                <Typography key={image.ide}>
                  {IDES[image.ide] ?? image.ide}: <code>{image.image}</code>
                </Typography>
              ))
            ))}
        </CardContent>
      </Card>
      <Card variant="outlined" aria-label="Listas padrão de pacotes">
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="h2">Listas padrão de pacotes</Typography>
          <Typography variant="body2" color="text.secondary">
            Todo projeto sem lista própria começa com estas. Os pacotes vêm sempre dos espelhos internos.
          </Typography>
          {defaults.result.state === 'ready' ? (
            RUNTIMES.map((runtime) => (
              <DefaultList
                key={runtime}
                runtime={runtime}
                saved={defaults.result.state === 'ready' ? defaults.result.data[runtime] : []}
                onSaved={defaults.set}
              />
            ))
          ) : (
            <Skeleton variant="rounded" height={120} />
          )}
        </CardContent>
      </Card>
      <Card variant="outlined" aria-label="Projetos com internet">
        <CardContent sx={{ display: 'grid', gap: 0.5 }}>
          <Typography variant="h2">Projetos com internet</Typography>
          {projects.result.state === 'ready' &&
            (projects.result.data.filter((p) => p.internet_access).length === 0 ? (
              <Typography color="text.secondary">Nenhum.</Typography>
            ) : (
              projects.result.data
                .filter((p) => p.internet_access)
                .map((p) => <Typography key={p.slug}>{p.name}</Typography>)
            ))}
          <Link component={RouterLink} to="../admin/projetos">
            Mudar em Projetos e retenção
          </Link>
        </CardContent>
      </Card>
    </Box>
  )
}

function DefaultList({
  runtime,
  saved,
  onSaved,
}: {
  runtime: Runtime
  saved: string[]
  onSaved: (lists: Record<Runtime, string[]>) => void
}) {
  const api = useApi()
  const [draft, setDraft] = useState(saved)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const changed = draft.join() !== saved.join()

  async function save() {
    try {
      onSaved(await adminApi(api).setPackageDefaults(runtime, draft))
      setMessage({ ok: true, text: 'Lista salva.' })
    } catch (failure) {
      setMessage({ ok: false, text: failure instanceof ApiError ? failure.message : errorText('internal_error') })
    }
  }

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <PackageList runtime={runtime} packages={draft} original={saved} onChange={setDraft} />
      {message && <Alert severity={message.ok ? 'success' : 'error'}>{message.text}</Alert>}
      {changed && (
        <Box>
          <Button variant="contained" size="small" onClick={() => void save()}>
            Salvar lista
          </Button>
        </Box>
      )}
    </Box>
  )
}
