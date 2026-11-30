import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import CardContent from '@mui/material/CardContent'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { newSessionApi, RUNTIMES, type Runtime } from '@/services/newSession'
import { type Me, projectsApi } from '@/services/projects'
import { type Ide, IDE_NAMES } from '@/services/sessions'
import { PackageList } from './PackageList'
import { SlotPicker } from './SlotPicker'

const IDES: { ide: Ide; offers: string }[] = [
  { ide: 'rstudio', offers: 'R, scripts e relatórios, Shiny' },
  { ide: 'jupyter', offers: 'Python em notebooks' },
  { ide: 'vscode', offers: 'Python, Node e qualquer código' },
]

const WAIT_REASON: Record<string, string> = {
  reservation: 'o servidor está reservado até lá',
  busy: 'o servidor está ocupado até lá',
  locked: 'outra sessão está no projeto até lá',
}

function clock(iso: string): string {
  const at = new Date(iso)
  return at.getMinutes() ? at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : `${at.getHours()}h`
}

function range(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i)
}

function gb(mb: number): string {
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}

/** Nova sessão (docs/TELAS.md section 2), "assim que possível"; the booked time is 3.4. */
export default function NewSessionPage() {
  const api = useApi()
  const { result } = useLoad(() => projectsApi(api).me())
  if (result.state === 'loading') return <Skeleton variant="rounded" height={320} sx={{ m: 3 }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: 3 }}>{result.error.message}</Alert>
  if (result.data.projects.length === 0) {
    return (
      <Typography sx={{ p: 3 }} color="text.secondary">
        Você ainda não participa de nenhum projeto. Peça ao admin para incluir você em um.
      </Typography>
    )
  }
  return <SessionForm me={result.data} />
}

function SessionForm({ me }: { me: Me }) {
  const api = useApi()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const asked = params.get('projeto')
  const limits = me.limits
  const [slug, setSlug] = useState(
    me.projects.some((p) => p.slug === asked) ? (asked as string) : me.projects[0].slug,
  )
  const [ide, setIde] = useState<Ide>('rstudio')
  const [cpus, setCpus] = useState(Math.min(Math.max(2, limits.cpus[0]), limits.cpus[1]))
  const [hours, setHours] = useState(Math.min(Math.max(4, limits.hours[0]), limits.hours[1]))
  // Edits of the lists, for the project they were made in: another project starts from its own.
  const [edited, setEdited] = useState<{ slug: string; lists: Partial<Record<Runtime, string[]>> }>({ slug, lists: {} })
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [mode, setMode] = useState<'asap' | 'scheduled'>(params.get('quando') === 'marcado' ? 'scheduled' : 'asap')
  // The chosen start, for the size and project it was chosen with: another choice clears it.
  const [picked, setPicked] = useState<{ key: string; start: string } | null>(null)
  const lists = useLoad(() => newSessionApi(api).packages(slug), [slug])
  const estimate = useLoad(() => newSessionApi(api).availability(slug, cpus, hours, undefined, 1), [slug, cpus, hours])
  const periods = useLoad(
    () => (mode === 'scheduled' ? newSessionApi(api).availability(slug, cpus, hours, undefined, 7) : Promise.resolve(null)),
    [mode, slug, cpus, hours],
  )
  const key = `${slug}:${cpus}:${hours}`
  const start = picked?.key === key ? picked.start : null
  const original = lists.result.state === 'ready' ? lists.result.data : null

  const packages = edited.slug === slug ? edited.lists : {}
  const listOf = (runtime: Runtime) => packages[runtime] ?? original?.[runtime] ?? []
  const project = me.projects.find((p) => p.slug === slug)

  async function submit() {
    setError(null)
    setSending(true)
    const chosen: Partial<Record<Runtime, string[]>> = {}
    for (const runtime of RUNTIMES[ide]) if (packages[runtime]) chosen[runtime] = packages[runtime]
    try {
      const created = await newSessionApi(api).request({
        project: slug,
        ide,
        cpus,
        hours,
        mode,
        ...(mode === 'scheduled' && start ? { start } : {}),
        ...(Object.keys(chosen).length ? { packages: chosen } : {}),
      })
      navigate('../sessoes', { state: { created: created.id } })
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'slot_taken') {
        setError('Esse horário acabou de ser ocupado. Escolha outro.')
        setPicked(null)
        periods.reload()
      } else if (failure instanceof ApiError && failure.code === 'too_many_sessions' && typeof failure.extra.limit === 'number') {
        setError(`Você já tem ${failure.extra.limit} sessões. Encerre uma para pedir outra.`)
      } else {
        setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
      }
      setSending(false)
    }
  }

  const asap = estimate.result.state === 'ready' ? estimate.result.data.asap : null
  return (
    <Box sx={{ p: 3, display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 320px' } }}>
      <Box sx={{ display: 'grid', gap: 3, alignContent: 'start', minWidth: 0 }}>
        <Typography variant="h1">Nova sessão</Typography>
        <TextField select label="Projeto" value={slug} onChange={(e) => setSlug(e.target.value)} sx={{ maxWidth: 420 }}>
          {me.projects.map((p) => (
            <MenuItem key={p.slug} value={p.slug}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>
        <Box role="radiogroup" aria-label="IDE" sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
          {IDES.map((option) => (
            <Card
              key={option.ide}
              variant="outlined"
              sx={{ borderColor: ide === option.ide ? 'primary.main' : undefined, borderWidth: ide === option.ide ? 2 : 1 }}
            >
              <CardActionArea role="radio" aria-checked={ide === option.ide} onClick={() => setIde(option.ide)}>
                <CardContent>
                  <Typography sx={{ fontWeight: 800 }}>{IDE_NAMES[option.ide]}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {option.offers}
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Box>
        <Box sx={{ display: 'grid', gap: 1 }}>
          <Typography variant="subtitle1">Núcleos</Typography>
          <ToggleButtonGroup
            exclusive
            value={cpus}
            onChange={(_, value: number | null) => value && setCpus(value)}
            aria-label="Núcleos"
            sx={{ flexWrap: 'wrap' }}
          >
            {range(limits.cpus[0], limits.cpus[1]).map((n) => (
              <ToggleButton key={n} value={n}>
                {n} · {gb(n * limits.memory_mb_per_cpu)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Typography variant="body2" color="text.secondary">
            Precisa de mais memória? Escolha mais núcleos.
          </Typography>
        </Box>
        <Box sx={{ display: 'grid', gap: 1 }}>
          <TextField
            select
            label="Duração"
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            sx={{ maxWidth: 200 }}
          >
            {range(limits.hours[0], limits.hours[1]).map((h) => (
              <MenuItem key={h} value={h}>
                {h} h
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="body2" color="text.secondary">
            A sessão fica ligada o tempo todo, mesmo com o navegador fechado. No fim do tempo ela é encerrada: o que
            estiver salvo na pasta fica.
          </Typography>
        </Box>
        <Box sx={{ display: 'grid', gap: 1 }}>
          <Typography variant="subtitle1">Quando</Typography>
          <ToggleButtonGroup
            exclusive
            value={mode}
            onChange={(_, value: 'asap' | 'scheduled' | null) => value && setMode(value)}
            aria-label="Quando"
          >
            <ToggleButton value="asap">Assim que possível</ToggleButton>
            <ToggleButton value="scheduled">Em um horário marcado</ToggleButton>
          </ToggleButtonGroup>
          {mode === 'scheduled' && (
            <SlotPicker
              availability={periods.result.state === 'ready' ? periods.result.data : null}
              chosen={start}
              onChoose={(at) => setPicked({ key, start: at })}
            />
          )}
        </Box>
        {original ? (
          RUNTIMES[ide].map((runtime) => (
            <PackageList
              key={runtime}
              runtime={runtime}
              packages={listOf(runtime)}
              original={original[runtime] ?? []}
              onChange={(list) => setEdited({ slug, lists: { ...packages, [runtime]: list } })}
            />
          ))
        ) : (
          <Skeleton variant="rounded" height={80} />
        )}
      </Box>
      <Card variant="outlined" sx={{ alignSelf: 'start' }} aria-label="Resumo">
        <CardContent sx={{ display: 'grid', gap: 1 }}>
          <Typography variant="h2">Resumo</Typography>
          <Typography>{project?.name}</Typography>
          <Typography>
            {IDE_NAMES[ide]} · {cpus} núcleos · {gb(cpus * limits.memory_mb_per_cpu)} · {hours} h
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Pacotes: sempre disponíveis
          </Typography>
          {mode === 'scheduled' ? (
            <Typography>
              {start
                ? `Garantido: ${new Date(start).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} das ${clock(start)} às ${clock(new Date(Date.parse(start) + hours * 3600e3).toISOString())}`
                : 'Escolha um horário livre.'}
            </Typography>
          ) : asap?.expected_start ? (
            <Typography>
              Previsão: começa por volta de {clock(asap.expected_start)}, termina às{' '}
              {clock(new Date(new Date(asap.expected_start).getTime() + hours * 3600e3).toISOString())}
              {asap.reason !== 'free' && WAIT_REASON[asap.reason] ? ` (${WAIT_REASON[asap.reason]})` : ''}.
            </Typography>
          ) : (
            asap && <Typography>Sem previsão para as próximas 24 h.</Typography>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {mode === 'scheduled' && (
            <Typography variant="body2" color="text.secondary">
              Até {limits.weekly_scheduled_hours} h agendadas por semana.
            </Typography>
          )}
          <Button
            variant="contained"
            disabled={sending || (mode === 'scheduled' && !start)}
            onClick={() => void submit()}
          >
            {mode === 'scheduled' ? 'Agendar sessão' : 'Pedir sessão'}
          </Button>
        </CardContent>
      </Card>
    </Box>
  )
}
