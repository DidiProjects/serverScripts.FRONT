import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { adminApi, type Client, type ClientCreate } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'
import ServiceOptions from './ServiceOptions'

const EMPTY = { authentik_client_id: '', authentik_application: '', name: '', slurm_account: '' }

function optionalNumber(value: string): number | null {
  return value.trim() === '' ? null : Number(value)
}

/** Serviços externos (docs/TELAS.md section 8): the services the platform knows (their account is
 * born in authentik), class, quotas and webhook address; register, change and suspend. */
export default function ServicesPage() {
  const api = useApi()
  const admin = adminApi(api)
  const { result, reload } = useLoad(() => admin.clients())
  const [form, setForm] = useState<Record<string, string>>({ ...EMPTY, weekly_hours: '', max_reservation_cpus: '' })
  const [secret, setSecret] = useState<{ name: string; value: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
      reload()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
    }
  }

  async function register() {
    const body: ClientCreate = {
      authentik_client_id: form.authentik_client_id.trim(),
      authentik_application: form.authentik_application.trim(),
      name: form.name.trim(),
      slurm_account: form.slurm_account.trim(),
      weekly_hours: optionalNumber(form.weekly_hours),
      max_reservation_cpus: optionalNumber(form.max_reservation_cpus),
    }
    await run(async () => {
      const created = await admin.registerClient(body)
      setSecret({ name: created.name, value: created.callback_secret })
      setForm({ ...EMPTY, weekly_hours: '', max_reservation_cpus: '' })
    })
  }

  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h1">Serviços externos</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {secret && (
        <Alert severity="warning" onClose={() => setSecret(null)}>
          Segredo dos webhooks de {secret.name}, mostrado só agora: <code>{secret.value}</code>. Entregue ao serviço por um
          canal seguro; ele confere a assinatura (X-Signature) com este valor.
        </Alert>
      )}
      {result.state === 'loading' && <Skeleton variant="rounded" height={160} />}
      {result.state === 'ready' && result.data.length === 0 && (
        <Typography color="text.secondary">Nenhum serviço cadastrado.</Typography>
      )}
      {result.state === 'ready' &&
        result.data.map((client) => (
          <ServiceCard
            key={client.id}
            client={client}
            onChange={(changes) => void run(() => admin.changeClient(client.id, changes))}
            run={run}
          />
        ))}
      <Card variant="outlined" aria-label="Cadastrar serviço">
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="h2">Cadastrar serviço</Typography>
          <Typography variant="body2" color="text.secondary">
            A conta do serviço nasce no authentik (client credentials); aqui ela ganha classe e cotas.
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            {(
              [
                ['authentik_client_id', 'Client ID no authentik'],
                ['authentik_application', 'Aplicação no authentik (slug)'],
                ['name', 'Nome'],
                ['slurm_account', 'Conta no Slurm'],
                ['weekly_hours', 'Horas de reserva por semana'],
                ['max_reservation_cpus', 'Núcleos por reserva'],
              ] as const
            ).map(([key, label]) => (
              <TextField
                key={key}
                label={label}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                sx={{ width: 240 }}
              />
            ))}
          </Box>
          <Box>
            <Button
              variant="contained"
              disabled={!form.authentik_client_id || !form.authentik_application || !form.name || !form.slurm_account}
              onClick={() => void register()}
            >
              Cadastrar
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  )
}

function ServiceCard({
  client,
  onChange,
  run,
}: {
  client: Client
  onChange: (changes: Partial<ClientCreate> & { state?: 'active' | 'suspended' }) => void
  run: (work: () => Promise<unknown>) => Promise<void>
}) {
  const [url, setUrl] = useState(client.callback_url ?? '')
  return (
    <Card variant="outlined" aria-label={`Serviço ${client.name}`}>
      <CardContent sx={{ display: 'grid', gap: 1.5 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h2" sx={{ flex: 1 }}>
            {client.name}
          </Typography>
          <Chip
            label={client.state === 'active' ? 'Ativo' : 'Suspenso'}
            color={client.state === 'active' ? 'success' : 'default'}
          />
        </Box>
        <Typography variant="body2" color="text.secondary">
          {client.authentik_client_id} · aplicação {client.authentik_application ?? '—'} · conta {client.slurm_account} · {client.weekly_hours ?? '∞'} h por semana ·{' '}
          {client.max_reservation_cpus ?? 'sem limite de'} núcleos por reserva
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Classe"
            value={client.client_class}
            onChange={(e) => onChange({ client_class: e.target.value as 'normal' | 'fundo' })}
            sx={{ width: 140 }}
          >
            <MenuItem value="normal">normal</MenuItem>
            <MenuItem value="fundo">fundo</MenuItem>
          </TextField>
          <TextField
            size="small"
            label="Endereço dos webhooks (https)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            sx={{ minWidth: 320, flex: 1 }}
          />
          <Button size="small" onClick={() => onChange({ callback_url: url || null })}>
            Salvar endereço
          </Button>
          <Button
            size="small"
            color={client.state === 'active' ? 'warning' : 'primary'}
            onClick={() => onChange({ state: client.state === 'active' ? 'suspended' : 'active' })}
          >
            {client.state === 'active' ? 'Suspender' : 'Reativar'}
          </Button>
        </Box>
        <ServiceOptions clientId={client.id} run={run} />
      </CardContent>
    </Card>
  )
}
