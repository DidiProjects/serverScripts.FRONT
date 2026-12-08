import ArrowDownward from '@mui/icons-material/ArrowDownward'
import ArrowUpward from '@mui/icons-material/ArrowUpward'
import DragIndicator from '@mui/icons-material/DragIndicator'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { adminApi, type ServiceOption, type ServiceOptionChange, type ServiceOptionCreate } from '@/services/admin'
import { useApi } from '@/services/api'

type Run = (work: () => Promise<unknown>) => Promise<void>

const FIELDS = [
  ['image_ref', 'Imagem (ghcr…@sha256:…)', 520],
  ['model', 'Modelo', 240],
  ['gpus', 'GPUs', 100],
  ['cpus', 'Núcleos', 100],
  ['max_minutes', 'Minutos por sessão', 160],
  ['idle_minutes', 'Minutos ocioso', 140],
  ['health_route', 'Rota de saúde', 160],
] as const

type Field = (typeof FIELDS)[number][0]
type Form = Record<Field, string>

const EMPTY: Form = {
  image_ref: '',
  model: '',
  gpus: '0',
  cpus: '',
  max_minutes: '',
  idle_minutes: '',
  health_route: '/health',
}

const REQUIRED: Field[] = ['image_ref', 'gpus', 'cpus', 'max_minutes', 'idle_minutes', 'health_route']

function formOf(option: ServiceOption): Form {
  return {
    image_ref: option.image_ref,
    model: option.model ?? '',
    gpus: String(option.gpus),
    cpus: String(option.cpus),
    max_minutes: String(option.max_minutes),
    idle_minutes: String(option.idle_minutes),
    health_route: option.health_route,
  }
}

function valuesOf(form: Form) {
  return {
    image_ref: form.image_ref.trim(),
    model: form.model.trim() || null,
    gpus: Number(form.gpus),
    cpus: Number(form.cpus),
    max_minutes: Number(form.max_minutes),
    idle_minutes: Number(form.idle_minutes),
    health_route: form.health_route.trim(),
  }
}

function imageName(option: ServiceOption): string {
  const repository = option.image_ref.split('@')[0].split('/').at(-1)
  return `${repository} · ${option.digest.replace('sha256:', '').slice(0, 12)}`
}

function moved(ids: string[], from: number, to: number): string[] {
  const next = [...ids]
  const [id] = next.splice(from, 1)
  next.splice(to, 0, id)
  return next
}

/** A client's services and their options (INFRA plan 5.10): opening a session tries a service's
 * options top to bottom, taking the first whose GPUs are free. Only active options are listed. */
export default function ServiceOptions({ clientId, run }: { clientId: string; run: Run }) {
  const admin = adminApi(useApi())
  const { result, reload } = useLoad(() => admin.serviceOptions(clientId), [clientId])
  const [adding, setAdding] = useState(false)
  const options = result.state === 'ready' ? result.data : []
  const services = [...new Set(options.map((option) => option.name))]

  return (
    <Box sx={{ display: 'grid', gap: 2 }} aria-label="Opções do serviço" role="group">
      {services.map((service) => (
        <ServiceList
          key={service}
          service={service}
          options={options.filter((option) => option.name === service)}
          clientId={clientId}
          run={run}
          reload={reload}
        />
      ))}
      {result.state === 'ready' && services.length === 0 && !adding && (
        <Typography color="text.secondary">Nenhuma opção cadastrada.</Typography>
      )}
      {adding ? (
        <OptionForm
          title="Nova opção"
          initial={EMPTY}
          service={services.length === 1 ? services[0] : ''}
          withService
          onCancel={() => setAdding(false)}
          onSave={async (form, service) =>
            run(async () => {
              const body: ServiceOptionCreate = { name: service, ...valuesOf(form) }
              await admin.addServiceOption(clientId, body)
              setAdding(false)
              reload()
            })
          }
        />
      ) : (
        <Box>
          <Button size="small" variant="outlined" onClick={() => setAdding(true)}>
            Nova opção
          </Button>
        </Box>
      )}
    </Box>
  )
}

function ServiceList({
  service,
  options,
  clientId,
  run,
  reload,
}: {
  service: string
  options: ServiceOption[]
  clientId: string
  run: Run
  reload: () => void
}) {
  const admin = adminApi(useApi())
  // The order shown while the new one is being saved, so a dropped row does not jump back.
  const [pending, setPending] = useState<string[] | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [retiring, setRetiring] = useState<string | null>(null)
  const byId = new Map(options.map((option) => [option.id, option]))
  const current = options.map((option) => option.id)
  const shownIds =
    pending && pending.every((id) => byId.has(id)) && pending.length === current.length ? pending : current
  const shown = shownIds.map((id) => byId.get(id) as ServiceOption)

  async function reorder(ids: string[]) {
    if (ids.join() === current.join()) return
    setPending(ids)
    await run(async () => {
      try {
        await admin.orderServiceOptions(clientId, service, ids)
        reload()
      } finally {
        setPending(null)
      }
    })
  }

  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Typography variant="h3">{service}</Typography>
      <Box sx={{ display: 'grid', gap: 1 }} aria-label={`Ordem de ${service}`} role="list">
        {shown.map((option, index) =>
          editing === option.id ? (
            <OptionForm
              key={option.id}
              listItem
              title={`Editar ${index + 1}ª opção`}
              initial={formOf(option)}
              service={service}
              onCancel={() => setEditing(null)}
              onSave={async (form) =>
                run(async () => {
                  const before = valuesOf(formOf(option))
                  const after = valuesOf(form)
                  const changes = Object.fromEntries(
                    Object.entries(after).filter(([key, value]) => before[key as keyof typeof before] !== value),
                  ) as ServiceOptionChange
                  if (Object.keys(changes).length > 0) await admin.changeServiceOption(option.id, changes)
                  setEditing(null)
                  reload()
                })
              }
            />
          ) : (
            <Paper
              key={option.id}
              role="listitem"
              variant="outlined"
              aria-label={`${index + 1}ª opção de ${service}`}
              draggable
              onDragStart={() => setDragged(index)}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                if (dragged !== null) void reorder(moved(shownIds, dragged, index))
                setDragged(null)
              }}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                p: 1.5,
                flexWrap: 'wrap',
                opacity: dragged === index ? 0.5 : 1,
                cursor: 'grab',
              }}
            >
              <DragIndicator color="action" aria-hidden />
              <Typography sx={{ fontWeight: 800, minWidth: 28 }}>{index + 1}º</Typography>
              <Box sx={{ flex: 1, minWidth: 240 }}>
                <Typography sx={{ fontWeight: 700 }}>
                  {option.model ?? 'sem modelo'} · {option.gpus > 0 ? `${option.gpus} GPU · ` : ''}
                  {option.cpus} núcleos
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                  {imageName(option)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  até {option.max_minutes} min por sessão · encerra após {option.idle_minutes} min ocioso
                </Typography>
              </Box>
              <IconButton
                size="small"
                aria-label={`Subir ${index + 1}ª opção`}
                disabled={index === 0}
                onClick={() => void reorder(moved(shownIds, index, index - 1))}
              >
                <ArrowUpward fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={`Descer ${index + 1}ª opção`}
                disabled={index === shown.length - 1}
                onClick={() => void reorder(moved(shownIds, index, index + 1))}
              >
                <ArrowDownward fontSize="small" />
              </IconButton>
              <Button size="small" onClick={() => setEditing(option.id)}>
                Editar
              </Button>
              {retiring === option.id ? (
                <>
                  <Button
                    size="small"
                    color="warning"
                    onClick={() =>
                      void run(async () => {
                        await admin.retireServiceOption(option.id)
                        setRetiring(null)
                        reload()
                      })
                    }
                  >
                    Confirmar
                  </Button>
                  <Button size="small" onClick={() => setRetiring(null)}>
                    Não
                  </Button>
                </>
              ) : (
                <Button size="small" color="warning" onClick={() => setRetiring(option.id)}>
                  Aposentar
                </Button>
              )}
            </Paper>
          ),
        )}
      </Box>
    </Box>
  )
}

function OptionForm({
  title,
  initial,
  service: initialService,
  withService = false,
  listItem = false,
  onSave,
  onCancel,
}: {
  title: string
  initial: Form
  service: string
  withService?: boolean
  listItem?: boolean
  onSave: (form: Form, service: string) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState(initial)
  const [service, setService] = useState(initialService)
  const ready = REQUIRED.every((key) => form[key].trim() !== '') && (!withService || service.trim() !== '')
  return (
    <Paper
      variant="outlined"
      sx={{ p: 2, display: 'grid', gap: 1.5 }}
      aria-label={title}
      role={listItem ? 'listitem' : 'group'}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        {withService && (
          <TextField
            size="small"
            label="Serviço"
            value={service}
            onChange={(e) => setService(e.target.value)}
            sx={{ width: 200 }}
          />
        )}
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
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button size="small" variant="contained" disabled={!ready} onClick={() => void onSave(form, service.trim())}>
          Salvar
        </Button>
        <Button size="small" onClick={onCancel}>
          Cancelar
        </Button>
      </Box>
    </Paper>
  )
}
