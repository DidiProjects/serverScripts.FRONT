import MailOutline from '@mui/icons-material/MailOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useEvents } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { projectsApi } from '@/services/projects'

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** The person's open invitations, at the top of Arquivos: by username (they last 2 days) or to
 * their e-mail. Accepting opens the project; an expired one is no longer listed. */
export function Invitations({ onJoined }: { onJoined: (slug: string) => void }) {
  const api = useApi()
  const projects = projectsApi(api)
  const { result, reload } = useLoad(() => projects.received())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEvents(['invitation.received'], reload)

  if (result.state !== 'ready' || result.data.length === 0) return null

  async function answer(id: string, accept: boolean) {
    setBusy(id)
    setError(null)
    try {
      if (accept) onJoined((await projects.acceptReceived(id)).slug)
      else await projects.declineReceived(id)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
      reload()
    }
    setBusy(null)
  }

  return (
    <Box component="section" aria-label="Convites para projetos" sx={{ display: 'grid', gap: 1, px: { xs: 1, sm: 2 }, pt: 1.5 }}>
      {error && <Alert severity="error">{error}</Alert>}
      {result.data.map((invitation) => (
        <Alert
          key={invitation.id}
          severity="info"
          icon={<MailOutline />}
          action={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                disabled={busy !== null}
                onClick={() => void answer(invitation.id, true)}
              >
                Aceitar
              </Button>
              <Button color="inherit" size="small" disabled={busy !== null} onClick={() => void answer(invitation.id, false)}>
                Recusar
              </Button>
            </Box>
          }
        >
          <Typography variant="body2">
            {invitation.invited_by ?? 'Um membro'} convidou você para <strong>{invitation.project}</strong> · vale até{' '}
            {day(invitation.expires_at)}
          </Typography>
        </Alert>
      ))}
    </Box>
  )
}
