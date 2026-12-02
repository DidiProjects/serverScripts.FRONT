import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { useApi } from '@/services/api'
import { projectsApi } from '@/services/projects'
import { PathCrumbs } from './PathCrumbs'

/** Choosing the folder to move `name` to: browse the project's folders, then "Mover para cá". */
export function MoveDialog({
  slug,
  from,
  name,
  onMove,
  onClose,
}: {
  slug: string
  from: string
  name: string
  onMove: (to: string) => void
  onClose: () => void
}) {
  const api = useApi()
  const [at, setAt] = useState(from)
  const { result } = useLoad(() => projectsApi(api).files(slug, at), [slug, at])
  const moving = from ? `${from}/${name}` : name
  const folders =
    result.state === 'ready'
      ? result.data.items
          .filter((item) => item.type === 'dir')
          .map((item) => (at ? `${at}/${item.name}` : item.name))
          .filter((folder) => folder !== moving)
      : []

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="move-title">
      <DialogTitle id="move-title">Mover {name}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1 }}>
        <PathCrumbs path={at} onOpen={setAt} />
        {result.state === 'error' && <Alert severity="error">{result.error.message}</Alert>}
        <List dense aria-label="Pastas">
          {folders.map((folder) => (
            <ListItemButton key={folder} onClick={() => setAt(folder)}>
              {folder.split('/').at(-1)}
            </ListItemButton>
          ))}
        </List>
        {result.state === 'ready' && folders.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            Sem pastas aqui.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" disabled={at === from} onClick={() => onMove(at)}>
          Mover para cá
        </Button>
      </DialogActions>
    </Dialog>
  )
}
