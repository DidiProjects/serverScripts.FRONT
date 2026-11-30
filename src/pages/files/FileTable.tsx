import Alert from '@mui/material/Alert'
import Link from '@mui/material/Link'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { useApi } from '@/services/api'
import { type FileItem, projectsApi } from '@/services/projects'

function sorted(items: FileItem[]): FileItem[] {
  return [...items].sort((a, b) =>
    a.type === b.type ? a.name.localeCompare(b.name, 'pt-BR') : a.type === 'dir' ? -1 : 1,
  )
}

/** The folder's entries. A folder opens on click; a file is only a name: there is nothing to
 * open, preview or download (CLAUDE.md). */
export function FileTable({
  slug,
  path,
  onOpenFolder,
}: {
  slug: string
  path: string
  onOpenFolder: (path: string) => void
}) {
  const api = useApi()
  const { result } = useLoad(() => projectsApi(api).files(slug, path), [slug, path])

  if (result.state === 'error') return <Alert severity="error">{result.error.message}</Alert>
  const items = result.state === 'ready' ? sorted(result.data.items) : []
  return (
    <Table size="small" aria-label="Arquivos da pasta">
      <TableHead>
        <TableRow>
          <TableCell>Nome</TableCell>
          <TableCell>Tipo</TableCell>
          <TableCell sx={{ textAlign: 'right' }}>Tamanho</TableCell>
          <TableCell>Alterado em</TableCell>
          <TableCell>Por</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {result.state === 'loading' &&
          [0, 1, 2].map((row) => (
            <TableRow key={row} data-testid="loading-row">
              <TableCell colSpan={5}>
                <Skeleton />
              </TableCell>
            </TableRow>
          ))}
        {result.state === 'ready' && items.length === 0 && (
          <TableRow>
            <TableCell colSpan={5}>
              <Typography color="text.secondary">Pasta vazia. Solte arquivos aqui.</Typography>
            </TableCell>
          </TableRow>
        )}
        {items.map((item) => {
          const full = path ? `${path}/${item.name}` : item.name
          return (
            <TableRow key={item.name} hover>
              <TableCell>
                {item.type === 'dir' ? (
                  <Link component="button" type="button" underline="hover" onClick={() => onOpenFolder(full)}>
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
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
