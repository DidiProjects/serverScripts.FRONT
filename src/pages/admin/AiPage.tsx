import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { dateTime } from '@/i18n/format'
import { errorText } from '@/i18n/messages'
import { adminApi, type AdminBatch } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'

const STATES: Record<string, string> = {
  queued: 'na fila',
  running: 'rodando',
  preempted: 'interrompido (volta sozinho)',
  done: 'concluído',
  timed_out: 'tempo de IA esgotado',
  cancelled: 'cancelado',
  failed: 'falhou',
}
const OPEN = new Set(['queued', 'running', 'preempted'])

function minutes(seconds: number): string {
  return `${Math.round(seconds / 60)} min`
}

/** IA em lotes (docs/TELAS.md section 9): the services' batches, items done, AI time and
 * interruptions; cancelling one. Never the items or the answers. */
export default function AiPage() {
  const api = useApi()
  const { result, reload } = useLoad(() => adminApi(api).batches())
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function cancel(id: string) {
    setError(null)
    try {
      await adminApi(api).cancelBatch(id)
      setCancelling(null)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  if (result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">IA em lotes</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Table size="small" aria-label="Lotes">
        <TableHead>
          <TableRow>
            <TableCell>Serviço</TableCell>
            <TableCell>Pedido em</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell>Itens</TableCell>
            <TableCell>Tempo de IA</TableCell>
            <TableCell>Interrupções</TableCell>
            <TableCell aria-label="Ações" />
          </TableRow>
        </TableHead>
        <TableBody>
          {result.data.length === 0 && (
            <TableRow>
              <TableCell colSpan={7}>Nenhum lote.</TableCell>
            </TableRow>
          )}
          {result.data.map((b: AdminBatch) => (
            <TableRow key={b.id}>
              <TableCell>{b.service}</TableCell>
              <TableCell>{dateTime(b.created_at)}</TableCell>
              <TableCell>{STATES[b.state] ?? b.state}</TableCell>
              <TableCell sx={{ minWidth: 140 }}>
                {b.items_done} de {b.items_total}
                <LinearProgress
                  variant="determinate"
                  value={b.items_total ? (b.items_done / b.items_total) * 100 : 0}
                  aria-label={`Itens de ${b.service}`}
                />
              </TableCell>
              <TableCell>
                {minutes(b.ai_seconds_used)} de {b.max_ai_minutes} min
              </TableCell>
              <TableCell>{b.preemptions}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {OPEN.has(b.state) &&
                  (cancelling === b.id ? (
                    <>
                      Cancelar o lote?{' '}
                      <Button size="small" color="error" onClick={() => void cancel(b.id)}>
                        Cancelar lote
                      </Button>
                      <Button size="small" onClick={() => setCancelling(null)}>
                        Não
                      </Button>
                    </>
                  ) : (
                    <Button size="small" color="error" onClick={() => setCancelling(b.id)}>
                      Cancelar
                    </Button>
                  ))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  )
}
