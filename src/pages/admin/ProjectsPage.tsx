import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Switch from '@mui/material/Switch'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { bytes, date } from '@/i18n/format'
import { errorText } from '@/i18n/messages'
import { type AdminProject, adminApi, type ProjectChange } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'
import { DECIMAL_INPUT, isDecimal } from './numeric'

const DAY = 24 * 3600 * 1000
const GIB = 1024 ** 3

type Pending =
  | { kind: 'quota'; slug: string; value: string }
  | { kind: 'internet'; slug: string; on: boolean }
  | { kind: 'alta'; slug: string; until: string }
  | { kind: 'close'; slug: string; typed: string }

/** Projetos e retenção (docs/TELAS.md section 10): space, retention, class and internet, and
 * closing a project. Metadata only: no file of any project appears here. */
export default function ProjectsPage() {
  const api = useApi()
  const admin = adminApi(api)
  const { result, reload } = useLoad(() => admin.projects())
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())

  async function run(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
      setPending(null)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }
  const change = (slug: string, changes: ProjectChange) => run(() => admin.changeProject(slug, changes))

  if (result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Projetos e retenção</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {pending?.kind === 'internet' && (
        <Alert
          severity="warning"
          action={
            <>
              <Button color="inherit" onClick={() => void change(pending.slug, { internet_access: pending.on })}>
                {pending.on ? 'Ligar' : 'Desligar'}
              </Button>
              <Button color="inherit" onClick={() => setPending(null)}>
                Cancelar
              </Button>
            </>
          }
        >
          {pending.on
            ? `Com internet, qualquer membro de ${pending.slug} pode enviar dados do projeto para fora. Vale a partir da próxima sessão, e fica registrado na auditoria.`
            : `Desligar a internet de ${pending.slug}? Vale a partir da próxima sessão.`}
        </Alert>
      )}
      <Table size="small" aria-label="Projetos">
        <TableHead>
          <TableRow>
            <TableCell>Projeto</TableCell>
            <TableCell>Membros</TableCell>
            <TableCell>Espaço</TableCell>
            <TableCell>Último uso</TableCell>
            <TableCell>Encerra em</TableCell>
            <TableCell>Classe</TableCell>
            <TableCell>Internet</TableCell>
            <TableCell aria-label="Ações" />
          </TableRow>
        </TableHead>
        <TableBody>
          {result.data.map((p: AdminProject) => {
            const days = Math.ceil((Date.parse(p.expires_at) - openedAt) / DAY)
            const row = pending?.slug === p.slug ? pending : null
            return (
              <TableRow key={p.slug}>
                <TableCell>
                  {p.name}
                  <Typography variant="body2" color="text.secondary">
                    {p.slug} · {p.kind === 'individual' ? 'individual' : 'equipe'}
                  </Typography>
                </TableCell>
                <TableCell>{p.members}</TableCell>
                <TableCell>
                  {row?.kind === 'quota' ? (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <TextField
                        size="small"
                        label="Cota (GB)"
                        value={row.value}
                        onChange={(e) => isDecimal(e.target.value) && setPending({ ...row, value: e.target.value })}
                        sx={{ width: 120 }}
                        slotProps={{ htmlInput: DECIMAL_INPUT }}
                      />
                      <Button size="small" onClick={() => void change(p.slug, { quota_bytes: Math.round(Number(row.value) * GIB) })}>
                        Salvar
                      </Button>
                    </Box>
                  ) : (
                    <Button
                      size="small"
                      onClick={() => setPending({ kind: 'quota', slug: p.slug, value: String(Math.round(p.quota_bytes / GIB)) })}
                    >
                      {bytes(p.used_bytes)} de {bytes(p.quota_bytes)}
                    </Button>
                  )}
                </TableCell>
                <TableCell>{date(p.last_used_at)}</TableCell>
                <TableCell>
                  {days} {days === 1 ? 'dia' : 'dias'}
                  <Button
                    size="small"
                    onClick={() =>
                      void change(p.slug, {
                        expires_at: new Date(Math.max(Date.parse(p.expires_at), openedAt) + 30 * DAY).toISOString(),
                      })
                    }
                  >
                    Estender 30 dias
                  </Button>
                </TableCell>
                <TableCell>
                  {p.project_class === 'alta' ? (
                    <>
                      alta{p.class_until ? ` até ${date(p.class_until)}` : ''}{' '}
                      <Button size="small" onClick={() => void change(p.slug, { project_class: 'normal' })}>
                        Voltar a normal
                      </Button>
                    </>
                  ) : row?.kind === 'alta' ? (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <TextField
                        size="small"
                        type="date"
                        label="Até"
                        value={row.until}
                        onChange={(e) => setPending({ ...row, until: e.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                      <Button
                        size="small"
                        disabled={!row.until}
                        onClick={() =>
                          void change(p.slug, {
                            project_class: 'alta',
                            class_until: new Date(`${row.until}T23:59:00`).toISOString(),
                          })
                        }
                      >
                        Salvar
                      </Button>
                    </Box>
                  ) : (
                    <>
                      normal{' '}
                      <Button size="small" onClick={() => setPending({ kind: 'alta', slug: p.slug, until: '' })}>
                        Classe alta
                      </Button>
                    </>
                  )}
                </TableCell>
                <TableCell>
                  <Switch
                    checked={p.internet_access}
                    onChange={(e) => setPending({ kind: 'internet', slug: p.slug, on: e.target.checked })}
                    slotProps={{ input: { 'aria-label': `Internet de ${p.slug}` } }}
                  />
                </TableCell>
                <TableCell>
                  {row?.kind === 'close' ? (
                    <Box sx={{ display: 'grid', gap: 1, minWidth: 260 }}>
                      <Typography variant="body2">
                        Apaga todos os arquivos e a chave de criptografia. Nem os backups poderão ser lidos. Não há volta.
                      </Typography>
                      <TextField
                        size="small"
                        label={`Digite ${p.slug} para confirmar`}
                        value={row.typed}
                        onChange={(e) => setPending({ ...row, typed: e.target.value })}
                      />
                      <Box>
                        <Button
                          size="small"
                          color="error"
                          variant="contained"
                          disabled={row.typed !== p.slug}
                          onClick={() => void run(() => admin.closeProject(p.slug))}
                        >
                          Encerrar e apagar tudo
                        </Button>
                        <Button size="small" onClick={() => setPending(null)}>
                          Cancelar
                        </Button>
                      </Box>
                    </Box>
                  ) : (
                    <Button size="small" color="error" onClick={() => setPending({ kind: 'close', slug: p.slug, typed: '' })}>
                      Encerrar
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Box>
  )
}
