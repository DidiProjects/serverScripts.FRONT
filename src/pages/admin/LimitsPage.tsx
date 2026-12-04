import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import FormControlLabel from '@mui/material/FormControlLabel'
import Skeleton from '@mui/material/Skeleton'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { type ReactNode, useState } from 'react'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { adminApi, type ClassLimit, type NodeSize, type Settings, type SettingsView } from '@/services/admin'
import { ApiError, useApi } from '@/services/api'
import { isWhole, WHOLE_INPUT } from './numeric'

/** The API's reasons for a refused setting, in the screen's words. */
const GIB = 1024 ** 3

const FIELD_REASONS: Record<string, string> = {
  invalid: 'Valor fora do permitido.',
  'must come before idle.end_minutes': 'O aviso precisa vir antes do fim.',
  'must come before retention.days': 'O aviso precisa vir antes do encerramento.',
  'minimum below one slot': 'A antecedência mínima precisa ser de pelo menos um bloco.',
  'min above max': 'O mínimo passou do máximo.',
  'default outside min and max': 'O padrão precisa ficar entre o mínimo e o máximo.',
}

function reasonText(reason: string): string {
  if (reason.startsWith('max above the node')) return 'O máximo passou dos núcleos do nó.'
  return FIELD_REASONS[reason] ?? (reason.startsWith('between') ? 'Valor fora do permitido.' : 'Valor inválido.')
}

function nodeText(node: NodeSize): string {
  const gb = (node.memory_mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return `Nó: ${node.cpus} núcleos · ${gb} GB`
}

type Key = keyof Settings

/** Prioridades e limites (docs/TELAS.md section 6): classes and how much each may hold, the
 * session limits, inactivity, the slack always left free and the AI window. */
export default function LimitsPage() {
  const api = useApi()
  const settings = useLoad(() => adminApi(api).settings())
  const classes = useLoad(() => adminApi(api).classes())
  if (settings.result.state === 'loading' || classes.result.state === 'loading') {
    return <Skeleton variant="rounded" height={320} sx={{ m: 3 }} />
  }
  if (settings.result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{settings.result.error.message}</Alert>
  if (classes.result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{classes.result.error.message}</Alert>
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3 }}>
      <Typography variant="h1">Prioridades e limites</Typography>
      <ClassesCard classes={classes.result.data} onSaved={classes.set} />
      <SettingsForm view={settings.result.data} onSaved={settings.set} />
    </Box>
  )
}

function ClassesCard({ classes, onSaved }: { classes: ClassLimit[]; onSaved: (c: ClassLimit[]) => void }) {
  const api = useApi()
  const [draft, setDraft] = useState<Record<string, string>>(
    Object.fromEntries(classes.map((c) => [c.job_class, c.max_cpus === null ? '' : String(c.max_cpus)])),
  )
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    const limits = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim() === '' ? null : Number(v)]))
    try {
      onSaved(await adminApi(api).changeClasses(limits))
      setMessage({ ok: true, text: 'Classes salvas.' })
    } catch (failure) {
      setMessage({ ok: false, text: failure instanceof ApiError ? failure.message : errorText('internal_error') })
    }
  }

  return (
    <Card variant="outlined" aria-label="Classes">
      <CardContent sx={{ display: 'grid', gap: 2 }}>
        <Typography variant="h2">Classes</Typography>
        <Typography variant="body2" color="text.secondary">
          Quanto cada classe pode ocupar ao mesmo tempo. Vazio: sem limite.
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          {classes.map((c) => (
            <TextField
              key={c.job_class}
              label={`Classe ${c.job_class} (prioridade ${c.priority})`}
              value={draft[c.job_class]}
              onChange={(e) => isWhole(e.target.value) && setDraft({ ...draft, [c.job_class]: e.target.value })}
              sx={{ maxWidth: 260 }}
              slotProps={{ htmlInput: WHOLE_INPUT }}
            />
          ))}
        </Box>
        {message && <Alert severity={message.ok ? 'success' : 'error'}>{message.text}</Alert>}
        <Box>
          <Button variant="contained" onClick={() => void save()}>
            Salvar classes
          </Button>
        </Box>
      </CardContent>
    </Card>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography variant="subtitle1">{title}</Typography>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>{children}</Box>
    </Box>
  )
}

function SettingsForm({ view, onSaved }: { view: SettingsView; onSaved: (v: SettingsView) => void }) {
  const api = useApi()
  const { settings, node } = view
  const [draft, setDraft] = useState<Settings>(settings)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  function put<K extends Key>(key: K, value: Settings[K]) {
    setDraft({ ...draft, [key]: value })
  }

  function number(label: string, key: Key, path?: string) {
    const holder = draft[key] as unknown
    const value = path ? (holder as Record<string, number>)[path] : (holder as number)
    return (
      <TextField
        key={`${key}.${path ?? ''}`}
        label={label}
        value={value ?? ''}
        error={Boolean(errors[key])}
        helperText={path === undefined || path === 'min' || path === 'cpus' ? errors[key] : undefined}
        onChange={(e) => {
          if (!isWhole(e.target.value)) return
          const next = Number(e.target.value)
          put(key, (path ? { ...(holder as object), [path]: next } : next) as Settings[typeof key])
        }}
        sx={{ width: 200 }}
        slotProps={{ htmlInput: WHOLE_INPUT }}
      />
    )
  }

  /** A size kept in bytes, edited in whole GB. */
  function gigabytes(label: string, key: 'project.default_quota_bytes') {
    return (
      <TextField
        key={key}
        label={label}
        value={Math.round(draft[key] / GIB)}
        error={Boolean(errors[key])}
        helperText={errors[key]}
        onChange={(e) => {
          if (!isWhole(e.target.value)) return
          put(key, Number(e.target.value) * GIB)
        }}
        sx={{ width: 200 }}
        slotProps={{ htmlInput: WHOLE_INPUT }}
      />
    )
  }

  async function save() {
    setErrors({})
    setMessage(null)
    const changes = Object.fromEntries(
      (Object.keys(draft) as Key[])
        .filter((key) => JSON.stringify(draft[key]) !== JSON.stringify(settings[key]))
        .map((key) => [key, draft[key]]),
    ) as Partial<Settings>
    if (Object.keys(changes).length === 0) return setMessage({ ok: true, text: 'Nada mudou.' })
    try {
      const saved = await adminApi(api).changeSettings(changes)
      onSaved(saved)
      setDraft(saved.settings)
      setMessage({ ok: true, text: 'Limites salvos.' })
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'invalid_request' && Object.keys(failure.fields).length) {
        setErrors(Object.fromEntries(Object.entries(failure.fields).map(([k, reason]) => [k, reasonText(reason)])))
        setMessage({ ok: false, text: 'Alguns valores não foram aceitos: veja os campos em vermelho.' })
      } else {
        setMessage({ ok: false, text: failure instanceof ApiError ? failure.message : errorText('internal_error') })
      }
    }
  }

  const window = draft['llm.window']
  return (
    <Card variant="outlined" aria-label="Limites">
      <CardContent sx={{ display: 'grid', gap: 3 }}>
        <Typography variant="h2">Limites</Typography>
        <Section title="Núcleos por sessão">
          {number('Mínimo', 'session.cpus', 'min')}
          {number('Máximo', 'session.cpus', 'max')}
          {number('Padrão', 'session.cpus', 'default')}
          {node && (
            <Typography color="text.secondary" sx={{ alignSelf: 'center' }}>
              {nodeText(node)}
            </Typography>
          )}
        </Section>
        <Section title="Horas por sessão">
          {number('Mínimo', 'session.hours', 'min')}
          {number('Máximo', 'session.hours', 'max')}
          {number('Padrão', 'session.hours', 'default')}
        </Section>
        <Section title="Por pessoa">
          {number('Sessões ao mesmo tempo', 'session.max_concurrent_per_person')}
          {number('Horas agendadas por semana', 'schedule.weekly_hours_per_person')}
        </Section>
        <Section title="Projetos">
          {number('Projetos por pessoa', 'project.max_per_person')}
          {gigabytes('Espaço de um projeto novo (GB)', 'project.default_quota_bytes')}
          {number('Apagado sem uso após (dias)', 'retention.days')}
          {number('Aviso antes (dias)', 'retention.warn_days')}
        </Section>
        <Section title="Antecedência do agendamento (minutos)">
          {number('Mínima', 'schedule.lead_minutes', 'min')}
          {number('Máxima', 'schedule.lead_minutes', 'max')}
        </Section>
        <Section title="Inatividade (minutos)">
          {number('Aviso', 'idle.warn_minutes')}
          {number('Fim', 'idle.end_minutes')}
        </Section>
        <Section title="Folga sempre livre (núcleos)">
          {number('Para agendamentos', 'schedule.reserve_slack', 'cpus')}
          {number('Para "assim que possível"', 'schedule.asap_slack', 'cpus')}
        </Section>
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <FormControlLabel
            control={
              <Switch
                checked={window !== null}
                onChange={(e) => put('llm.window', e.target.checked ? { start: '01:00', hours: 6, cpus: 8 } : null)}
              />
            }
            label="Janela da IA todos os dias"
          />
          {window && (
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <TextField
                label="Início (UTC)"
                value={window.start}
                error={Boolean(errors['llm.window'])}
                helperText={errors['llm.window']}
                onChange={(e) => put('llm.window', { ...window, start: e.target.value })}
                sx={{ width: 160 }}
              />
              <TextField
                label="Horas"
                value={window.hours}
                onChange={(e) => isWhole(e.target.value) && put('llm.window', { ...window, hours: Number(e.target.value) })}
                sx={{ width: 120 }}
                slotProps={{ htmlInput: WHOLE_INPUT }}
              />
              <TextField
                label="Núcleos"
                value={window.cpus}
                onChange={(e) => isWhole(e.target.value) && put('llm.window', { ...window, cpus: Number(e.target.value) })}
                sx={{ width: 120 }}
                slotProps={{ htmlInput: WHOLE_INPUT }}
              />
            </Box>
          )}
        </Box>
        {message && <Alert severity={message.ok ? 'success' : 'error'}>{message.text}</Alert>}
        <Box>
          <Button variant="contained" onClick={() => void save()}>
            Salvar limites
          </Button>
        </Box>
      </CardContent>
    </Card>
  )
}
