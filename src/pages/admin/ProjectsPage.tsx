import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Skeleton from '@mui/material/Skeleton'
import Switch from '@mui/material/Switch'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useEvents } from '@/hooks/useEvents'
import { useLoad } from '@/hooks/useLoad'
import { bytes, date } from '@/i18n/format'
import { errorText } from '@/i18n/messages'
import { type AdminProject, adminApi, type ProjectChange, type UsageChanged } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'
import { DECIMAL_INPUT, isDecimal } from './numeric'

const DAY = 24 * 3600 * 1000
const GIB = 1024 ** 3

type Pending =
  | { kind: 'quota'; slug: string; value: string }
  | { kind: 'internet'; slug: string; on: boolean }
  | { kind: 'alta'; slug: string; until: string }
  | { kind: 'close'; slug: string; typed: string }
  | { kind: 'remove'; slug: string; username: string; name: string }

/** Projetos e retenção (docs/TELAS.md section 10): space, retention, class and internet, who is in
 * each project, removing a member and closing a project. Projects are made and joined by people
 * (decided 2026-12-03). Metadata only: no file of any project appears here. */
export default function ProjectsPage() {
  const api = useApi()
  const admin = adminApi(api)
  const { result, reload, set } = useLoad(() => admin.projects())
  useEvents(['project.usage_changed'], (event) => {
    const usage = event.data as UsageChanged
    if (result.state !== 'ready') return
    set(result.data.map((p) => (p.slug === usage.project ? { ...p, used_bytes: usage.used, quota_bytes: usage.quota } : p)))
  })
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())

  async function run(work: () => Promise<unknown>, refused?: (failure: ApiError) => string | undefined) {
    setError(null)
    try {
      await work()
      setPending(null)
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? (refused?.(failure) ?? failure.message) : errorText('internal_error'))
    }
  }
  const remove = (slug: string, username: string) =>
    run(
      () => admin.removeMember(slug, username),
      (failure) =>
        failure.code === 'project_in_use'
          ? 'Essa pessoa tem sessão aberta, na fila ou marcada no projeto. Encerre a sessão antes.'
          : failure.code === 'invalid_request'
            ? 'É o único membro do projeto: encerre o projeto em vez disso.'
            : undefined,
    )
  const change = (slug: string, changes: ProjectChange) => run(() => admin.changeProject(slug, changes))

  if (result.state === 'loading') return <Skeleton variant="rounded" height={240} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Projetos e retenção</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {pending?.kind === 'remove' && (
        <Alert
          severity="warning"
          action={
            <>
              <Button color="inherit" onClick={() => void remove(pending.slug, pending.username)}>
                Remover
              </Button>
              <Button color="inherit" onClick={() => setPending(null)}>
                Cancelar
              </Button>
            </>
          }
        >
          Remover {pending.name} de {pending.slug}? A pessoa deixa de ver os arquivos e de abrir sessões no projeto.
        </Alert>
      )}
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
                <TableCell>
                  {p.people.map((person) => (
                    <Box key={person.username} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
                      <Typography variant="body2">{person.display_name ?? person.username}</Typography>
                      <Tooltip title="Remover do projeto">
                        <IconButton
                          size="small"
                          aria-label={`Remover ${person.username} de ${p.slug}`}
                          onClick={() =>
                            setPending({
                              kind: 'remove',
                              slug: p.slug,
                              username: person.username,
                              name: person.display_name ?? person.username,
                            })
                          }
                        >
                          <PersonRemoveOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  ))}
                </TableCell>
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
