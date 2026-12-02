import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import Skeleton from '@mui/material/Skeleton'
import Switch from '@mui/material/Switch'
import Tab from '@mui/material/Tab'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { bytes, dateTime } from '@/i18n/format'
import { adminApi, type AuditRecord, auditDetail as detail, type EgressRecord } from '@/services/admin'
import { useApi } from '@/services/api'

function csv(rows: string[][]): string {
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** Auditoria (docs/TELAS.md section 12): the audit, filterable, with CSV export, and the "Saída"
 * tab with what left the sessions and what was blocked. */
export default function AuditPage() {
  const [tab, setTab] = useState(0)
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Auditoria</Typography>
      <Tabs value={tab} onChange={(_, value: number) => setTab(value)}>
        <Tab label="Auditoria" />
        <Tab label="Saída" />
      </Tabs>
      {tab === 0 ? <AuditTab /> : <EgressTab />}
    </Box>
  )
}

function AuditTab() {
  const api = useApi()
  const [action, setAction] = useState('')
  const [project, setProject] = useState('')
  const [filters, setFilters] = useState({ action: '', project: '' })
  const [older, setOlder] = useState<AuditRecord[]>([])
  const { result } = useLoad(() => adminApi(api).audit(filters), [filters.action, filters.project])

  const rows = result.state === 'ready' ? [...result.data, ...older] : []
  async function more() {
    const last = rows.at(-1)
    if (!last) return
    const next = await adminApi(api).audit({ ...filters, before: last.id })
    setOlder((current) => [...current, ...next])
  }

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label="Ação" value={action} onChange={(e) => setAction(e.target.value)} />
        <TextField size="small" label="Projeto" value={project} onChange={(e) => setProject(e.target.value)} />
        <Button
          onClick={() => {
            setOlder([])
            setFilters({ action: action.trim(), project: project.trim() })
          }}
        >
          Filtrar
        </Button>
        <Button
          disabled={rows.length === 0}
          onClick={() =>
            download(
              'auditoria.csv',
              csv([
                ['quando', 'quem', 'ação', 'projeto', 'detalhe'],
                ...rows.map((r) => [r.at, r.actor ?? r.actor_kind, r.action, r.project ?? '', detail(r)]),
              ]),
            )
          }
        >
          Exportar CSV
        </Button>
      </Box>
      {result.state === 'loading' && <Skeleton variant="rounded" height={200} />}
      {result.state === 'error' && <Alert severity="error">{result.error.message}</Alert>}
      {result.state === 'ready' && (
        <Table size="small" aria-label="Registros">
          <TableHead>
            <TableRow>
              <TableCell>Quando</TableCell>
              <TableCell>Quem</TableCell>
              <TableCell>Ação</TableCell>
              <TableCell>Projeto</TableCell>
              <TableCell>Detalhe</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{dateTime(r.at)}</TableCell>
                <TableCell>{r.actor ?? r.actor_kind}</TableCell>
                <TableCell>{r.action}</TableCell>
                <TableCell>{r.project ?? '—'}</TableCell>
                <TableCell>{detail(r)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {rows.length >= 100 && (
        <Box>
          <Button onClick={() => void more()}>Mais antigos</Button>
        </Box>
      )}
    </Box>
  )
}

function EgressTab() {
  const api = useApi()
  const [blocked, setBlocked] = useState(false)
  const { result } = useLoad(() => adminApi(api).egress(blocked ? { decision: 'blocked' } : {}), [blocked])
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <FormControlLabel control={<Switch checked={blocked} onChange={(e) => setBlocked(e.target.checked)} />} label="Só bloqueios" />
      {result.state === 'loading' && <Skeleton variant="rounded" height={200} />}
      {result.state === 'error' && <Alert severity="error">{result.error.message}</Alert>}
      {result.state === 'ready' && (
        <Table size="small" aria-label="Saídas">
          <TableHead>
            <TableRow>
              <TableCell>Quando</TableCell>
              <TableCell>Sessão</TableCell>
              <TableCell>Origem</TableCell>
              <TableCell>Destino</TableCell>
              <TableCell>Enviado</TableCell>
              <TableCell>Recebido</TableCell>
              <TableCell>Decisão</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.data.map((e: EgressRecord) => (
              <TableRow key={e.id}>
                <TableCell>{dateTime(e.at)}</TableCell>
                <TableCell>{e.person ? `${e.person} em ${e.project}` : '—'}</TableCell>
                <TableCell>{e.source}</TableCell>
                <TableCell>
                  {e.destination}
                  {e.commits !== null && ` · ${e.commits} commits`}
                  {e.changes !== null && ` · ${e.changes} arquivos`}
                </TableCell>
                <TableCell>{bytes(e.bytes_out)}</TableCell>
                <TableCell>{bytes(e.bytes_in)}</TableCell>
                <TableCell>{e.decision === 'blocked' ? `bloqueado (${e.block_reason ?? '—'})` : 'permitido'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  )
}
