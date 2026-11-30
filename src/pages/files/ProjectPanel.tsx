import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import LinearProgress from '@mui/material/LinearProgress'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { useApi } from '@/services/api'
import { projectsApi } from '@/services/projects'

/** The project's card: who is in it, its space against the quota, its last use. */
export function ProjectPanel({ slug }: { slug: string }) {
  const api = useApi()
  const { result } = useLoad(() => projectsApi(api).project(slug), [slug])

  if (result.state === 'loading') return <Skeleton variant="rounded" height={180} />
  if (result.state === 'error') return <Alert severity="error">{result.error.message}</Alert>
  const project = result.data
  const share = project.disk.quota ? Math.min(100, (project.disk.used / project.disk.quota) * 100) : 0
  const people = project.members.length
  return (
    <Card variant="outlined" aria-label="Quadro do projeto">
      <CardContent sx={{ display: 'grid', gap: 1.5 }}>
        <Typography variant="h2">{project.name}</Typography>
        <Typography color="text.secondary">
          {project.kind === 'individual' ? 'Individual' : `Equipe com ${people} ${people === 1 ? 'pessoa' : 'pessoas'}`}
        </Typography>
        <div>
          <Typography variant="body2">
            {bytes(project.disk.used)} de {bytes(project.disk.quota)}
          </Typography>
          <LinearProgress variant="determinate" value={share} aria-label="Espaço usado" />
        </div>
        <Typography variant="body2" color="text.secondary">
          Último uso: {dateTime(project.last_used_at)}
        </Typography>
        <Button component={RouterLink} to={`../sessoes/nova?projeto=${encodeURIComponent(slug)}`} variant="contained">
          Abrir este projeto num IDE
        </Button>
      </CardContent>
    </Card>
  )
}
