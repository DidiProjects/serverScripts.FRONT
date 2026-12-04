import Close from '@mui/icons-material/Close'
import ContentCopy from '@mui/icons-material/ContentCopy'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { type FormEvent, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { useShell } from '@/remote/shell'
import { ApiError, useApi } from '@/services/api'
import { type ProjectDetail, projectsApi } from '@/services/projects'
import { NO_PASSWORD_MANAGER } from './drive/model'

const message = (failure: unknown) => (failure instanceof ApiError ? failure.message : errorText('internal_error'))

/** Why an invitation was refused, from the field code the API gives. */
const INVITE_REFUSED: Record<string, string> = {
  invalid: 'Informe um e-mail ou um usuário válido.',
  unknown: 'Não há conta com esse usuário.',
  member: 'Essa pessoa já está no projeto.',
  pending: 'Já há um convite pendente para essa pessoa. Cancele-o para enviar outro.',
  too_many: 'O projeto já tem 20 convites pendentes. Cancele algum para enviar outro.',
  daily_limit: 'Você enviou 20 convites nas últimas 24 horas. Tente mais tarde.',
}

function inviteRefused(failure: unknown): string {
  const reason = failure instanceof ApiError ? (failure.fields.email ?? failure.fields.username) : undefined
  return (reason && INVITE_REFUSED[reason]) || message(failure)
}

function leaveRefused(failure: unknown): string {
  return failure instanceof ApiError && failure.code === 'project_in_use'
    ? 'Você tem uma sessão aberta, na fila ou marcada neste projeto. Encerre-a antes de sair.'
    : message(failure)
}

function day(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** A new project: only its name; the creator is its first member. */
export function NewProjectDialog({ onCreated, onClose }: { onCreated: (slug: string) => void; onClose: () => void }) {
  const api = useApi()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim().length < 2) return setError('Dê ao projeto um nome com pelo menos 2 caracteres.')
    setBusy(true)
    setError(null)
    try {
      onCreated((await projectsApi(api).create(name.trim())).slug)
    } catch (failure) {
      setError(message(failure))
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={(event) => void submit(event)}>
        <DialogTitle>Novo projeto</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2 }}>
          <TextField
            autoFocus
            label="Nome do projeto"
            value={name}
            onChange={(event) => setName(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 80, autoComplete: 'off', ...NO_PASSWORD_MANAGER } }}
            sx={{ mt: 1 }}
          />
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            Criar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

/** Who is in the project and who was invited, like Drive's "Compartilhar": any member invites by
 * e-mail, revokes a pending invitation or leaves (the last member closes the project instead). */
export function ShareDialog({
  project,
  onChanged,
  onLeft,
  onClose,
}: {
  project: ProjectDetail
  onChanged: () => void
  onLeft: () => void
  onClose: () => void
}) {
  const api = useApi()
  const shell = useShell()
  const projects = projectsApi(api)
  const pending = useLoad(() => projects.invitations(project.slug), [project.slug])
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ to: string; link: string | null } | null>(null)
  const [leaving, setLeaving] = useState(false)
  const alone = project.members.length <= 1

  async function invite(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSent(null)
    try {
      const created = await projects.invite(project.slug, to.trim())
      setSent({ to: created.email ?? created.username ?? to.trim(), link: created.link })
      setTo('')
      pending.reload()
    } catch (failure) {
      setError(inviteRefused(failure))
    }
    setBusy(false)
  }

  async function run(work: () => Promise<unknown>, after: () => void, refused = message) {
    setError(null)
    try {
      await work()
      after()
    } catch (failure) {
      setError(refused(failure))
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      shell.notify('Link copiado.', 'success')
    } catch {
      shell.notify('Não foi possível copiar; selecione o link e copie.', 'warning')
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 6 }}>
        Compartilhar “{project.name}”
        <IconButton aria-label="Fechar" onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <Close />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Box component="form" onSubmit={(event) => void invite(event)} sx={{ display: 'flex', gap: 1, pt: 1 }}>
          <TextField
            label="Convidar por e-mail ou usuário"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 254, autoComplete: 'off', ...NO_PASSWORD_MANAGER } }}
            sx={{ flex: 1 }}
          />
          <Button type="submit" variant="contained" disabled={busy || !to.trim()}>
            Convidar
          </Button>
        </Box>
        {sent?.link && (
          <Alert
            severity="success"
            action={
              <Button color="inherit" size="small" startIcon={<ContentCopy />} onClick={() => void copy(sent.link!)}>
                Copiar link
              </Button>
            }
          >
            Convite enviado para {sent.to}. O link vale por 7 dias, uma vez, só para a conta desse e-mail.
          </Alert>
        )}
        {sent && !sent.link && (
          <Alert severity="success">
            Convite enviado para {sent.to}. A pessoa vê o convite ao entrar no Servidor; ele vale por 2 dias.
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}

        <Box>
          <Typography variant="subtitle2">Pessoas com acesso</Typography>
          <List dense disablePadding aria-label="Membros">
            {project.members.map((member) => (
              <ListItem key={member.username} disableGutters>
                <ListItemText
                  primary={`${member.display_name ?? member.username}${member.username === shell.user.username ? ' (você)' : ''}`}
                  secondary={member.username}
                />
              </ListItem>
            ))}
          </List>
        </Box>

        <Box>
          <Typography variant="subtitle2">Convites pendentes</Typography>
          {pending.result.state === 'loading' && <Skeleton variant="rounded" height={36} />}
          {pending.result.state === 'ready' &&
            (pending.result.data.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Nenhum.
              </Typography>
            ) : (
              <List dense disablePadding aria-label="Convites pendentes">
                {pending.result.data.map((invitation) => (
                  <ListItem
                    key={invitation.id}
                    disableGutters
                    secondaryAction={
                      <Tooltip title="Cancelar convite">
                        <IconButton
                          edge="end"
                          aria-label={`Cancelar convite de ${invitation.email ?? invitation.username}`}
                          onClick={() => {
                            // The "sent" notice would still announce an invitation that no longer exists.
                            if (sent?.to === (invitation.email ?? invitation.username)) setSent(null)
                            void run(() => projects.revoke(project.slug, invitation.id), pending.reload)
                          }}
                        >
                          <Close fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    }
                  >
                    <ListItemText
                      primary={invitation.email ?? invitation.username}
                      secondary={`${invitation.email ? 'por e-mail' : 'por usuário'} · vale até ${day(invitation.expires_at)}`}
                    />
                  </ListItem>
                ))}
              </List>
            ))}
        </Box>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between', px: 3, pb: 2 }}>
        {alone ? (
          <Typography variant="body2" color="text.secondary">
            Você é o único membro.
          </Typography>
        ) : leaving ? (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Typography variant="body2">Sair de {project.name}?</Typography>
            <Button color="error" onClick={() => void run(() => projects.leave(project.slug), onLeft, leaveRefused)}>
              Sair
            </Button>
            <Button onClick={() => setLeaving(false)}>Não</Button>
          </Box>
        ) : (
          <Button color="error" onClick={() => setLeaving(true)}>
            Sair do projeto
          </Button>
        )}
        <Button onClick={() => onChanged()}>Concluído</Button>
      </DialogActions>
    </Dialog>
  )
}
