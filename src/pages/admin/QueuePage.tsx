import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { adminApi, JOB_CLASSES, type QueueEntry } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'

const IDES: Record<string, string> = {
  rstudio: 'RStudio',
  jupyter: 'JupyterLab',
  vscode: 'VS Code',
  terminal: 'Terminal',
}
const REFRESH_MS = 15_000

/** Fila completa (docs/TELAS.md section 5): every live session with its class and resources;
 * change a job's class, give one more hour, end it. Refreshed every 15 s. */
export default function QueuePage() {
  const api = useApi()
  const { result, reload } = useLoad(() => adminApi(api).queue())
  const [only, setOnly] = useState('todas')
  const [ending, setEnding] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setInterval(reload, REFRESH_MS)
    return () => clearInterval(timer)
  }, [reload])

  async function act(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
      setEnding(null)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  if (result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  const rows = result.data.sessions.filter((s) => only === 'todas' || s.job_class === only)
  const admin = adminApi(api)
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Fila completa</Typography>
      <TextField select label="Classe" value={only} onChange={(e) => setOnly(e.target.value)} sx={{ maxWidth: 200 }}>
        <MenuItem value="todas">Todas</MenuItem>
        {JOB_CLASSES.map((c) => (
          <MenuItem key={c} value={c}>
            {c}
          </MenuItem>
        ))}
      </TextField>
      {error && <Alert severity="error">{error}</Alert>}
      <Table size="small" aria-label="Fila">
        <TableHead>
          <TableRow>
            <TableCell>O quê</TableCell>
            <TableCell>Projeto</TableCell>
            <TableCell>Pessoa</TableCell>
            <TableCell>Classe</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell>Recursos</TableCell>
            <TableCell aria-label="Ações" />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={7}>Nada na fila.</TableCell>
            </TableRow>
          )}
          {rows.map((s: QueueEntry) => (
            <TableRow key={s.session_id}>
              <TableCell>{IDES[s.ide] ?? s.ide}</TableCell>
              <TableCell>{s.project}</TableCell>
              <TableCell>{s.person}</TableCell>
              <TableCell>
                {s.slurm_job_id ? (
                  <TextField
                    select
                    size="small"
                    value={s.job_class ?? ''}
                    onChange={(e) => void act(() => admin.setClass(s.slurm_job_id as number, e.target.value))}
                    slotProps={{ htmlInput: { 'aria-label': `Classe de ${s.person} em ${s.project}` } }}
                  >
                    {JOB_CLASSES.map((c) => (
                      <MenuItem key={c} value={c}>
                        {c}
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  '—'
                )}
              </TableCell>
              <TableCell>{s.state}</TableCell>
              <TableCell>
                {s.cpus} núcleos · {(s.memory_mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {ending === s.session_id ? (
                  <>
                    Encerrar?{' '}
                    <Button size="small" color="error" onClick={() => void act(() => admin.endSession(s.session_id))}>
                      Encerrar
                    </Button>
                    <Button size="small" onClick={() => setEnding(null)}>
                      Não
                    </Button>
                  </>
                ) : (
                  <>
                    {['starting', 'ready'].includes(s.state) && (
                      <Button size="small" onClick={() => void act(() => admin.extendSession(s.session_id, 'PT1H'))}>
                        +1 h
                      </Button>
                    )}
                    <Button size="small" color="error" onClick={() => setEnding(s.session_id)}>
                      Encerrar
                    </Button>
                  </>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}
