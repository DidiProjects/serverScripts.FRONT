import CreateNewFolderOutlined from '@mui/icons-material/CreateNewFolderOutlined'
import DeleteOutline from '@mui/icons-material/DeleteOutlined'
import DriveFileMoveOutlined from '@mui/icons-material/DriveFileMoveOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { badName, type FileItem, projectsApi } from '@/services/projects'
import { MoveDialog } from './MoveDialog'

function sorted(items: FileItem[]): FileItem[] {
  return [...items].sort((a, b) =>
    a.type === b.type ? a.name.localeCompare(b.name, 'pt-BR') : a.type === 'dir' ? -1 : 1,
  )
}

function freeName(items: FileItem[]): string {
  const names = new Set(items.map((item) => item.name))
  let name = 'Nova pasta'
  for (let n = 2; names.has(name); n += 1) name = `Nova pasta ${n}`
  return name
}

type Editing = { kind: 'rename'; name: string } | { kind: 'delete'; name: string } | { kind: 'move'; name: string }

/** The folder's entries and what can be done to them. A folder opens on click; a file is only a
 * name: there is nothing to open, preview or download (CLAUDE.md). `locked` disables rename, move
 * and delete while another person's session holds the project. */
export function FileTable({
  slug,
  path,
  locked = false,
  version = 0,
  onOpenFolder,
}: {
  slug: string
  path: string
  locked?: boolean
  /** Bumped from outside (an upload finished) to list the folder again. */
  version?: number
  onOpenFolder: (path: string) => void
}) {
  const api = useApi()
  const files = projectsApi(api)
  const { result, reload } = useLoad(() => files.files(slug, path), [slug, path, version])
  const [editing, setEditing] = useState<Editing | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const at = (name: string) => (path ? `${path}/${name}` : name)

  async function act(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
      setEditing(null)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  function startRename(name: string) {
    setDraft(name)
    setEditing({ kind: 'rename', name })
  }

  function saveRename(name: string) {
    const next = draft.trim()
    if (next === name) return setEditing(null)
    if (badName(next)) return setError(errorText('invalid_path'))
    void act(() => files.rename(slug, at(name), next))
  }

  async function newFolder() {
    const items = result.state === 'ready' ? result.data.items : []
    const name = freeName(items)
    setError(null)
    try {
      await files.mkdir(slug, at(name))
      reload()
      startRename(name)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  if (result.state === 'error') return <Alert severity="error">{result.error.message}</Alert>
  const items = result.state === 'ready' ? sorted(result.data.items) : []
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Box>
        <Button startIcon={<CreateNewFolderOutlined />} onClick={() => void newFolder()}>
          Nova pasta
        </Button>
      </Box>
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      <Table size="small" aria-label="Arquivos da pasta">
        <TableHead>
          <TableRow>
            <TableCell>Nome</TableCell>
            <TableCell>Tipo</TableCell>
            <TableCell sx={{ textAlign: 'right' }}>Tamanho</TableCell>
            <TableCell>Alterado em</TableCell>
            <TableCell>Por</TableCell>
            <TableCell sx={{ width: 140 }} aria-label="Ações" />
          </TableRow>
        </TableHead>
        <TableBody>
          {result.state === 'loading' &&
            [0, 1, 2].map((row) => (
              <TableRow key={row}>
                <TableCell colSpan={6}>
                  <Skeleton />
                </TableCell>
              </TableRow>
            ))}
          {result.state === 'ready' && items.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography color="text.secondary">Pasta vazia. Solte arquivos aqui.</Typography>
              </TableCell>
            </TableRow>
          )}
          {items.map((item) => {
            const renaming = editing?.kind === 'rename' && editing.name === item.name
            const deleting = editing?.kind === 'delete' && editing.name === item.name
            return (
              <TableRow key={item.name} hover>
                <TableCell>
                  {renaming ? (
                    <TextField
                      size="small"
                      autoFocus
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') saveRename(item.name)
                        if (event.key === 'Escape') setEditing(null)
                      }}
                      slotProps={{ htmlInput: { 'aria-label': `Novo nome de ${item.name}` } }}
                    />
                  ) : item.type === 'dir' ? (
                    <Link component="button" type="button" underline="hover" onClick={() => onOpenFolder(at(item.name))}>
                      {item.name}
                    </Link>
                  ) : (
                    item.name
                  )}
                </TableCell>
                <TableCell>{item.type === 'dir' ? 'Pasta' : 'Arquivo'}</TableCell>
                <TableCell sx={{ textAlign: 'right' }}>{item.type === 'dir' ? '' : bytes(item.size)}</TableCell>
                <TableCell>{dateTime(item.modified_at)}</TableCell>
                <TableCell>{item.modified_by ?? '—'}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {deleting ? (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Typography variant="body2">
                        {item.type === 'dir' ? 'Apagar a pasta e tudo dentro?' : 'Apagar?'}
                      </Typography>
                      <Button size="small" color="error" onClick={() => void act(() => files.remove(slug, [at(item.name)]))}>
                        Apagar
                      </Button>
                      <Button size="small" onClick={() => setEditing(null)}>
                        Não
                      </Button>
                    </Box>
                  ) : (
                    <>
                      <Tooltip title="Renomear">
                        <span>
                          <IconButton aria-label={`Renomear ${item.name}`} disabled={locked} onClick={() => startRename(item.name)}>
                            <EditOutlined fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Mover">
                        <span>
                          <IconButton
                            aria-label={`Mover ${item.name}`}
                            disabled={locked}
                            onClick={() => setEditing({ kind: 'move', name: item.name })}
                          >
                            <DriveFileMoveOutlined fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Apagar">
                        <span>
                          <IconButton
                            aria-label={`Apagar ${item.name}`}
                            disabled={locked}
                            onClick={() => setEditing({ kind: 'delete', name: item.name })}
                          >
                            <DeleteOutline fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {editing?.kind === 'move' && (
        <MoveDialog
          slug={slug}
          from={path}
          name={editing.name}
          onClose={() => setEditing(null)}
          onMove={(to) => void act(() => files.move(slug, [at(editing.name)], to))}
        />
      )}
    </Box>
  )
}
