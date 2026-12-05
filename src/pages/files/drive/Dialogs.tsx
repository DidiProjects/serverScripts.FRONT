import ArrowBack from '@mui/icons-material/ArrowBack'
import ChevronRight from '@mui/icons-material/ChevronRight'
import Folder from '@mui/icons-material/Folder'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { type FormEvent, useRef, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { useApi } from '@/services/api'
import { badName, projectsApi } from '@/services/projects'
import { canMove, join, nameOf, NO_PASSWORD_MANAGER, parentOf } from './model'

/** New folder and rename: one field, Enter saves; the name is checked before asking the API. */
export function NameDialog({
  title,
  initial,
  action,
  onSubmit,
  onClose,
}: {
  title: string
  initial: string
  action: string
  onSubmit: (name: string) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)
  const bad = badName(name)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setTouched(true)
    if (bad || busy) return
    setBusy(true)
    try {
      await onSubmit(name.trim())
    } finally {
      setBusy(false)
    }
  }

  // The name without its extension is selected once, as in Drive, so typing replaces only the
  // name. A ref callback runs on every render: without the flag each key re-selected the text.
  const selectedOnce = useRef(false)
  const selectName = (input: HTMLInputElement | null) => {
    if (!input || selectedOnce.current) return
    selectedOnce.current = true
    const dot = initial.lastIndexOf('.')
    input.setSelectionRange(0, dot > 0 ? dot : initial.length)
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="name-dialog-title">
      <form onSubmit={submit} noValidate>
        <DialogTitle id="name-dialog-title">{title}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            label="Nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            inputRef={selectName}
            slotProps={{ htmlInput: { autoComplete: 'off', spellCheck: false, ...NO_PASSWORD_MANAGER } }}
            error={touched && bad}
            helperText={touched && bad ? 'Não pode ser vazio, começar com ponto nem ter barra.' : ' '}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={busy || (touched && bad)}>
            {action}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export function DeleteDialog({
  paths,
  folders,
  onConfirm,
  onClose,
}: {
  paths: string[]
  /** How many of `paths` are folders: only then does the warning speak of their contents. */
  folders: number
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const one = paths.length === 1
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="delete-dialog-title">
      <DialogTitle id="delete-dialog-title">{one ? `Apagar "${nameOf(paths[0])}"?` : `Apagar ${paths.length} itens?`}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary">
          {folders === 1 && 'A pasta vai com tudo o que tem dentro. '}
          {folders > 1 && 'As pastas vão com tudo o que têm dentro. '}
          Não há lixeira: não dá para desfazer.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} autoFocus>
          Cancelar
        </Button>
        <Button
          color="error"
          variant="contained"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onConfirm()
            } finally {
              setBusy(false)
            }
          }}
        >
          Apagar
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/** Move: browse the project's folders from the current one, then "Mover aqui". */
export function MoveDialog({
  slug,
  projectName,
  paths,
  start,
  onMove,
  onClose,
}: {
  slug: string
  projectName: string
  paths: string[]
  start: string
  onMove: (to: string) => Promise<void>
  onClose: () => void
}) {
  const api = useApi()
  const [at, setAt] = useState(start)
  const [busy, setBusy] = useState(false)
  const listing = useLoad(() => projectsApi(api).files(slug, at), [slug, at])
  const folders =
    listing.result.state === 'ready'
      ? listing.result.data.items.filter((i) => i.type === 'dir').map((i) => join(at, i.name))
      : []
  const allowed = canMove(paths, at)
  const title = paths.length === 1 ? `Mover "${nameOf(paths[0])}"` : `Mover ${paths.length} itens`

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="move-dialog-title">
      <DialogTitle id="move-dialog-title">{title}</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1 }}>
          <IconButton size="small" aria-label="Pasta de cima" disabled={!at} onClick={() => setAt(parentOf(at))}>
            <ArrowBack fontSize="small" />
          </IconButton>
          <Typography sx={{ fontWeight: 700 }} noWrap>
            {at ? nameOf(at) : projectName}
          </Typography>
        </Box>
        {listing.result.state === 'loading' && <Skeleton variant="rectangular" height={160} />}
        {listing.result.state === 'ready' && folders.length === 0 && (
          <Typography color="text.secondary" sx={{ px: 2, py: 3 }}>
            Nenhuma pasta aqui dentro.
          </Typography>
        )}
        <List dense aria-label="Pastas" sx={{ maxHeight: 320, overflowY: 'auto' }}>
          {folders.map((folder) => {
            const self = paths.includes(folder)
            return (
              <ListItemButton key={folder} disabled={self} onClick={() => setAt(folder)}>
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <Folder sx={{ color: '#8f9aa8' }} />
                </ListItemIcon>
                <ListItemText primary={nameOf(folder)} />
                <ChevronRight color="action" />
              </ListItemButton>
            )
          })}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          disabled={busy || !allowed}
          onClick={async () => {
            setBusy(true)
            try {
              await onMove(at)
            } finally {
              setBusy(false)
            }
          }}
        >
          Mover aqui
        </Button>
      </DialogActions>
    </Dialog>
  )
}
