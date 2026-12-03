import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { projectsApi } from '@/services/projects'

/** The token comes after # in the e-mailed link: a fragment never reaches a server or its logs. */
const tokenInAddress = () => window.location.hash.replace(/^#/, '')

/** An invitation to a project (decided 2026-12-03): who invited and to what, then joining. Only the
 * account with the invited e-mail can accept; the API checks it. */
export default function InvitePage() {
  const api = useApi()
  const navigate = useNavigate()
  const [token] = useState(tokenInAddress)
  // Read once, then cleared from the address bar and the history.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
  }, [])
  const preview = useLoad(
    () => (token ? projectsApi(api).previewInvitation(token) : Promise.reject(new ApiError('invitation_invalid', 404))),
    [token],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function accept() {
    setBusy(true)
    setError(null)
    try {
      const project = await projectsApi(api).acceptInvitation(token)
      navigate(`../arquivos?projeto=${encodeURIComponent(project.slug)}`, { replace: true })
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
      setBusy(false)
    }
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, display: 'grid', placeItems: 'start center' }}>
      <Card variant="outlined" sx={{ width: '100%', maxWidth: 480 }}>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="h5" component="h1">
            Convite para um projeto
          </Typography>
          {preview.result.state === 'loading' && <Skeleton variant="rounded" height={64} />}
          {preview.result.state === 'error' && (
            <>
              <Alert severity="error">
                {preview.result.error.code === 'invitation_invalid' || !token
                  ? 'Este convite não vale mais: já foi usado, foi cancelado ou venceu. Peça um novo a quem convidou.'
                  : preview.result.error.message}
              </Alert>
              <Button component={RouterLink} to="../arquivos">
                Ir para Arquivos
              </Button>
            </>
          )}
          {preview.result.state === 'ready' && (
            <>
              <Typography>
                {preview.result.data.invited_by ?? 'Um membro'} convidou você para{' '}
                <strong>{preview.result.data.project}</strong>
                {preview.result.data.members > 1 ? `, com ${preview.result.data.members} membros.` : '.'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Ao aceitar, você vê e altera os arquivos do projeto e abre sessões nele, como os outros membros.
              </Typography>
              {error && <Alert severity="error">{error}</Alert>}
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button variant="contained" disabled={busy} onClick={() => void accept()}>
                  Aceitar e entrar
                </Button>
                <Button component={RouterLink} to="../arquivos">
                  Agora não
                </Button>
              </Box>
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
