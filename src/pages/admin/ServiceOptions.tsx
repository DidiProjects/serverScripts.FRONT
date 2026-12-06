import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { adminApi, type ServiceOptionCreate } from '@/services/admin'
import { useApi } from '@/services/api'

const FIELDS = [
  ['name', 'Serviço', 200],
  ['preference', 'Preferência (1–9)', 140],
  ['image_ref', 'Imagem (ghcr…@sha256:…)', 520],
  ['models', 'Modelos (separados por vírgula)', 320],
  ['health_route', 'Rota de saúde', 160],
  ['gpus', 'GPUs', 100],
  ['cpus', 'Núcleos', 100],
  ['max_minutes', 'Minutos por sessão', 160],
  ['idle_minutes', 'Minutos ocioso', 140],
] as const

type Field = (typeof FIELDS)[number][0]

const EMPTY: Record<Field, string> = {
  name: '',
  preference: '1',
  image_ref: '',
  models: '',
  health_route: '/health',
  gpus: '0',
  cpus: '',
  max_minutes: '',
  idle_minutes: '',
}

/** A service's options (INFRA plan 5.10): opening a session tries the active ones by preference. */
export default function ServiceOptions({
  clientId,
  run,
}: {
  clientId: string
  run: (work: () => Promise<unknown>) => Promise<void>
}) {
  const admin = adminApi(useApi())
  const { result, reload } = useLoad(() => admin.serviceOptions(clientId), [clientId])
  const [form, setForm] = useState(EMPTY)
  const ready = FIELDS.every(([key]) => key === 'models' || form[key].trim() !== '')

  async function add() {
    const body: ServiceOptionCreate = {
      name: form.name.trim(),
      preference: Number(form.preference),
      image_ref: form.image_ref.trim(),
      models: form.models
        .split(',')
        .map((model) => model.trim())
        .filter(Boolean),
      health_route: form.health_route.trim(),
      gpus: Number(form.gpus),
      cpus: Number(form.cpus),
      max_minutes: Number(form.max_minutes),
      idle_minutes: Number(form.idle_minutes),
    }
    await run(async () => {
      await admin.addServiceOption(clientId, body)
      setForm(EMPTY)
      reload()
    })
  }

  async function retire(id: string) {
    await run(async () => {
      await admin.retireServiceOption(id)
      reload()
    })
  }

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }} aria-label="Opções do serviço">
      <Typography variant="h3">Opções</Typography>
      {result.state === 'ready' && result.data.length > 0 && (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Serviço</TableCell>
                <TableCell>Preferência</TableCell>
                <TableCell>Imagem</TableCell>
                <TableCell>Modelos</TableCell>
                <TableCell>GPUs</TableCell>
                <TableCell>Núcleos</TableCell>
                <TableCell>Minutos</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {result.data.map((option) => (
                <TableRow key={option.id}>
                  <TableCell>{option.name}</TableCell>
                  <TableCell>{option.preference}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{option.digest.slice(0, 19)}</TableCell>
                  <TableCell>{option.models.join(', ') || '—'}</TableCell>
                  <TableCell>{option.gpus}</TableCell>
                  <TableCell>{option.cpus}</TableCell>
                  <TableCell>
                    {option.max_minutes} · ocioso {option.idle_minutes}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={option.state === 'active' ? 'Ativa' : 'Aposentada'}
                      color={option.state === 'active' ? 'success' : 'default'}
                    />
                  </TableCell>
                  <TableCell>
                    {option.state === 'active' && (
                      <Button size="small" color="warning" onClick={() => void retire(option.id)}>
                        Aposentar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        {FIELDS.map(([key, label, width]) => (
          <TextField
            key={key}
            size="small"
            label={label}
            value={form[key]}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            sx={{ width }}
          />
        ))}
        <Button size="small" variant="outlined" disabled={!ready} onClick={() => void add()}>
          Cadastrar opção
        </Button>
      </Box>
    </Box>
  )
}
