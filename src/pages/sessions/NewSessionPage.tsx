import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import MenuItem from '@mui/material/MenuItem'
import Skeleton from '@mui/material/Skeleton'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { ptBR } from '@mui/x-date-pickers/locales'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/pt-br'
import { useState } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router'
import { useLoad } from '@/hooks/useLoad'
import { errorText } from '@/i18n/messages'
import { ApiError, useApi } from '@/services/api'
import { clockText, durationProblem, durationText, isoDuration, minutesOf, parseClock } from '@/services/duration'
import { type Availability, newSessionApi, RUNTIMES, type Runtime, starts } from '@/services/newSession'
import { type Me, projectsApi } from '@/services/projects'
import { type Ide, IDE_NAMES } from '@/services/sessions'
import { PackageList } from './PackageList'

const IDES: Ide[] = ['jupyter', 'rstudio', 'vscode', 'terminal']

const WAIT_REASON: Record<string, string> = {
  reservation: 'o servidor está reservado até lá',
  busy: 'o servidor está ocupado até lá',
  locked: 'outra sessão está no projeto até lá',
}

const DAYS_AHEAD = 14
const pickerText = ptBR.components.MuiLocalizationProvider.defaultProps.localeText

function gb(mb: number): string {
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`
}

/** The memory `cpus` cores bring, or null while the API could not read the node. */
function memoryOf(cpus: number, perCpu: number | null): string | null {
  return perCpu === null ? null : gb(cpus * perCpu)
}

function clock(at: Dayjs | string): string {
  return dayjs(at).format('HH:mm')
}

function cores(n: number): string {
  return n === 1 ? '1 núcleo' : `${n} núcleos`
}

/** The free periods of one day, clipped to it, as [start, end) pairs. */
function periodsOn(availability: Availability, day: Dayjs): [Dayjs, Dayjs][] {
  const from = day.startOf('day')
  const to = from.add(1, 'day')
  return availability.windows
    .map((w): [Dayjs, Dayjs] => [dayjs(w.start), dayjs(w.end)])
    .filter(([s, e]) => s.isBefore(to) && e.isAfter(from))
    .map(([s, e]): [Dayjs, Dayjs] => [s.isBefore(from) ? from : s, e.isAfter(to) ? to : e])
}

/** Nova sessão (docs/TELAS.md section 2): the IDE comes from the card that opened it. */
export default function NewSessionPage() {
  const api = useApi()
  const [params] = useSearchParams()
  const { result } = useLoad(() => projectsApi(api).me())
  if (result.state === 'loading') return <Skeleton variant="rounded" height={320} sx={{ m: { xs: 2, sm: 3 } }} />
  if (result.state === 'error') return <Alert severity="error" sx={{ m: { xs: 2, sm: 3 } }}>{result.error.message}</Alert>
  if (result.data.projects.length === 0) {
    return (
      <Typography sx={{ p: { xs: 2, sm: 3 } }} color="text.secondary">
        Você ainda não participa de nenhum projeto. Peça ao admin para incluir você em um.
      </Typography>
    )
  }
  const asked = params.get('ide') as Ide | null
  return <SessionForm me={result.data} initialIde={asked && IDES.includes(asked) ? asked : 'jupyter'} />
}

function SessionForm({ me, initialIde }: { me: Me; initialIde: Ide }) {
  const api = useApi()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const asked = params.get('projeto')
  const limits = me.limits
  const minMinutes = minutesOf(limits.duration[0])
  const maxMinutes = minutesOf(limits.duration[1])
  const [slug, setSlug] = useState(me.projects.some((p) => p.slug === asked) ? (asked as string) : me.projects[0].slug)
  const [ide, setIde] = useState<Ide>(initialIde)
  const [cpus, setCpus] = useState(Math.min(Math.max(limits.cpus_default, limits.cpus[0]), limits.cpus[1]))
  const [durationDraft, setDurationDraft] = useState(clockText(minutesOf(limits.duration_default)))
  // Edits of the lists, for the project they were made in: another project starts from its own.
  const [edited, setEdited] = useState<{ slug: string; lists: Partial<Record<Runtime, string[]>> }>({ slug, lists: {} })
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [mode, setMode] = useState<'asap' | 'scheduled'>(params.get('quando') === 'marcado' ? 'scheduled' : 'asap')
  const [day, setDay] = useState<Dayjs | null>(null)
  const [timeDraft, setTimeDraft] = useState('')

  const minutes = parseClock(durationDraft)
  const durationError = durationProblem(minutes, minMinutes, maxMinutes)
  const duration = durationError ? null : isoDuration(minutes as number)

  const lists = useLoad(() => newSessionApi(api).packages(slug), [slug])
  const estimate = useLoad(
    () => (duration ? newSessionApi(api).availability(slug, cpus, duration, undefined, 1) : Promise.resolve(null)),
    [slug, cpus, duration],
  )
  const free = useLoad(
    () =>
      mode === 'scheduled' && duration
        ? newSessionApi(api).availability(slug, cpus, duration, undefined, DAYS_AHEAD)
        : Promise.resolve(null),
    [mode, slug, cpus, duration],
  )
  const availability = free.result.state === 'ready' ? free.result.data : null
  const possible = new Set(availability ? starts(availability).map((s) => Date.parse(s)) : [])
  const freeDays = new Set([...possible].map((at) => dayjs(at).format('YYYY-MM-DD')))
  const shownDay = day && freeDays.has(day.format('YYYY-MM-DD')) ? day : null
  const typed = parseClock(timeDraft)
  const start = shownDay && typed !== null && typed < 24 * 60 ? shownDay.startOf('day').add(typed, 'minute') : null
  const startFree = start !== null && possible.has(start.valueOf())

  const original = lists.result.state === 'ready' ? lists.result.data : null
  const packages = edited.slug === slug ? edited.lists : {}
  const listOf = (runtime: Runtime) => packages[runtime] ?? original?.[runtime] ?? []
  const changedPackages = RUNTIMES[ide].filter((r) => packages[r]).length
  const packageCount = RUNTIMES[ide].reduce((sum, r) => sum + listOf(r).length, 0)
  const project = me.projects.find((p) => p.slug === slug)
  // Internet is the project's (the admin sets it), never a field here; the summary says it before
  // the person asks (TELAS 2): the form said nothing of it (production, 2026-12-03).
  const detail = useLoad(() => projectsApi(api).project(slug), [slug])
  const allowed = detail.result.state === 'ready' ? detail.result.data.internet === true : undefined
  // The admin decides whether the project may reach the internet; the person, session by session,
  // whether this one does: off unless turned on.
  const [online, setOnline] = useState(false)
  const internet = allowed === undefined ? undefined : allowed && online
  const cpuOptions = Array.from({ length: limits.cpus[1] - limits.cpus[0] + 1 }, (_, i) => limits.cpus[0] + i)

  async function submit() {
    if (!duration) return
    setError(null)
    setSending(true)
    const chosen: Partial<Record<Runtime, string[]>> = {}
    for (const runtime of RUNTIMES[ide]) if (packages[runtime]) chosen[runtime] = packages[runtime]
    try {
      const created = await newSessionApi(api).request({
        project: slug,
        ide,
        cpus,
        duration,
        mode,
        // RFC 3339 with the browser's offset, which the API requires.
        ...(mode === 'scheduled' && start ? { start: start.format() } : {}),
        ...(Object.keys(chosen).length ? { packages: chosen } : {}),
        ...(allowed ? { internet: online } : {}),
      })
      navigate('../sessoes', { state: { created: created.id } })
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'slot_taken') {
        setError('Esse horário acabou de ser ocupado. Escolha outro.')
        free.reload()
      } else if (failure instanceof ApiError && failure.code === 'too_many_sessions' && typeof failure.extra.limit === 'number') {
        setError(`Você já tem ${failure.extra.limit} sessões. Encerre uma para pedir outra.`)
      } else {
        setError(failure instanceof ApiError ? failure.message : errorText('internal_error'))
      }
      setSending(false)
    }
  }

  const asap = estimate.result.state === 'ready' ? estimate.result.data?.asap : null
  // "As soon as possible" waits for cores, never for another person's session in the project: the
  // API refuses it (project_locked). The form said "starts around 05:30" and then the request was
  // refused (production, 2026-12-03), so a locked project offers a booked time from then instead.
  const locked = mode === 'asap' && asap?.reason === 'locked'
  const ready = duration !== null && ((mode === 'asap' && !locked) || startFree)
  const bookAfterLock = () => {
    if (!asap?.expected_start) return
    const slot = estimate.result.state === 'ready' ? (estimate.result.data?.slot_minutes ?? 30) : 30
    const at = dayjs(asap.expected_start)
    const minutes = at.hour() * 60 + at.minute()
    const first = at.startOf('day').add(Math.ceil(minutes / slot) * slot, 'minute')
    setMode('scheduled')
    setDay(first)
    setTimeDraft(clock(first))
  }
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="pt-br" localeText={pickerText}>
      <Box sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 2, maxWidth: 1180, mx: 'auto' }}>
        <Button component={RouterLink} to="../sessoes" sx={{ justifySelf: 'start' }}>
          ← Sessões
        </Button>
        <Typography variant="h1">Nova sessão de {IDE_NAMES[ide]}</Typography>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 340px' }, alignItems: 'start' }}>
          <Card variant="outlined">
            <CardContent sx={{ display: 'grid', gap: 3, p: { xs: 2, sm: 3 } }}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' } }}>
                <TextField select label="Projeto" value={slug} onChange={(e) => setSlug(e.target.value)}>
                  {me.projects.map((p) => (
                    <MenuItem key={p.slug} value={p.slug}>
                      {p.name}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField select label="IDE" value={ide} onChange={(e) => setIde(e.target.value as Ide)}>
                  {IDES.map((option) => (
                    <MenuItem key={option} value={option}>
                      {IDE_NAMES[option]}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>

              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                <Autocomplete
                  options={cpuOptions}
                  value={cpus}
                  disableClearable
                  onChange={(_, value) => setCpus(value)}
                  getOptionLabel={(n) => cores(n)}
                  renderOption={({ key, ...props }, n) => (
                    <Box component="li" key={key} {...props} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                      <span>{cores(n)}</span>
                      <Typography component="span" color="text.secondary">
                        {memoryOf(n, limits.memory_mb_per_cpu)}
                      </Typography>
                    </Box>
                  )}
                  renderInput={(input) => (
                    <TextField
                      {...input}
                      label="Núcleos"
                      helperText={
                        limits.memory_mb_per_cpu === null
                          ? 'A memória vem com os núcleos.'
                          : `${memoryOf(cpus, limits.memory_mb_per_cpu)} de memória: ela vem com os núcleos.`
                      }
                    />
                  )}
                />
                <TextField
                  label="Duração"
                  value={durationDraft}
                  onChange={(e) => setDurationDraft(e.target.value)}
                  error={Boolean(durationError)}
                  helperText={durationError ?? `horas:minutos · de ${clockText(minMinutes)} a ${clockText(maxMinutes)}`}
                  slotProps={{ htmlInput: { inputMode: 'numeric', placeholder: 'hh:mm' } }}
                />
              </Box>

              <Box sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="subtitle1">Quando</Typography>
                <ToggleButtonGroup
                  exclusive
                  value={mode}
                  onChange={(_, value: 'asap' | 'scheduled' | null) => value && setMode(value)}
                  aria-label="Quando"
                  sx={{ flexWrap: 'wrap' }}
                >
                  <ToggleButton value="asap">Assim que possível</ToggleButton>
                  <ToggleButton value="scheduled">Horário marcado</ToggleButton>
                </ToggleButtonGroup>
                {mode === 'scheduled' &&
                  (!duration ? (
                    <Alert severity="info">Corrija a duração para ver os horários livres.</Alert>
                  ) : !availability ? (
                    <Skeleton variant="rounded" height={300} />
                  ) : freeDays.size === 0 ? (
                    <Alert severity="info">
                      Nenhum horário livre nos próximos {DAYS_AHEAD} dias para esse tamanho. Tente menos núcleos ou menos tempo.
                    </Alert>
                  ) : (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
                      <DateCalendar
                        value={shownDay}
                        onChange={(value: Dayjs | null) => setDay(value)}
                        disablePast
                        maxDate={dayjs().add(DAYS_AHEAD, 'day')}
                        shouldDisableDate={(d: Dayjs) => !freeDays.has(d.format('YYYY-MM-DD'))}
                        sx={{ m: 0, border: 1, borderColor: 'divider', borderRadius: '16px', maxWidth: '100%' }}
                      />
                      <Box sx={{ display: 'grid', gap: 1.5, flex: '1 1 220px', minWidth: 0 }}>
                        {shownDay ? (
                          <>
                            <TextField
                              label="Começa às"
                              value={timeDraft}
                              onChange={(e) => setTimeDraft(e.target.value)}
                              error={timeDraft !== '' && !startFree}
                              helperText={
                                timeDraft !== '' && !startFree
                                  ? 'Esse horário não está livre para esse tamanho. Escolha um dos períodos abaixo.'
                                  : `${shownDay.format('dddd, DD/MM')} · digite a hora, por exemplo 09:00`
                              }
                              slotProps={{ htmlInput: { inputMode: 'numeric', placeholder: 'hh:mm' } }}
                              sx={{ maxWidth: 220 }}
                            />
                            <Typography variant="subtitle2">Livre nesse dia</Typography>
                            <Box role="group" aria-label="Períodos livres" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                              {availability &&
                                periodsOn(availability, shownDay).map(([s, e]) => (
                                  <Chip
                                    key={s.valueOf()}
                                    color="success"
                                    variant="outlined"
                                    label={`${clock(s)} – ${clock(e)}`}
                                    onClick={() => setTimeDraft(clock(s))}
                                  />
                                ))}
                            </Box>
                          </>
                        ) : (
                          <Typography color="text.secondary">Escolha um dia no calendário: os outros estão cheios.</Typography>
                        )}
                      </Box>
                    </Box>
                  ))}
              </Box>

              {allowed && (
                <Box sx={{ border: 1, borderColor: 'divider', borderRadius: '12px', px: 2, py: 1 }}>
                  <FormControlLabel
                    control={<Switch checked={online} onChange={(e) => setOnline(e.target.checked)} />}
                    label="Acesso à internet nesta sessão"
                  />
                  <Typography variant="caption" color="text.secondary" component="p">
                    {online
                      ? 'A sessão pode enviar dados do projeto para fora; cada conexão fica registrada.'
                      : 'Desligado: pacotes vêm dos espelhos internos e o git não alcança repositórios remotos.'}
                  </Typography>
                </Box>
              )}
              <Accordion disableGutters variant="outlined" sx={{ borderRadius: '12px', '&:before': { display: 'none' } }}>
                <AccordionSummary expandIcon={<span aria-hidden="true">▾</span>}>
                  <Typography sx={{ fontWeight: 700 }}>
                    Pacotes instalados antes de abrir · {packageCount}
                    {changedPackages ? ' · alterados' : ''}
                  </Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ display: 'grid', gap: 2 }}>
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
                </AccordionDetails>
              </Accordion>
            </CardContent>
          </Card>

          <Card variant="outlined" aria-label="Resumo" sx={{ position: { md: 'sticky' }, top: { md: 16 } }}>
            <CardContent sx={{ display: 'grid', gap: 1.5 }}>
              <Typography variant="h2">Resumo</Typography>
              <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px' }}>
                <Typography component="dt" color="text.secondary">IDE</Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 700 }}>{IDE_NAMES[ide]}</Typography>
                <Typography component="dt" color="text.secondary">Projeto</Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 700 }}>{project?.name}</Typography>
                <Typography component="dt" color="text.secondary">Tamanho</Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 700 }}>
                  {[cores(cpus), memoryOf(cpus, limits.memory_mb_per_cpu)].filter(Boolean).join(' · ')}
                </Typography>
                <Typography component="dt" color="text.secondary">Duração</Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 700 }}>{minutes !== null && !durationError ? durationText(minutes) : '—'}</Typography>
                <Typography component="dt" color="text.secondary">Começa</Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 700 }}>
                  {mode === 'scheduled'
                    ? startFree && start
                      ? `${start.format('DD/MM')} às ${clock(start)}, garantido`
                      : 'escolha dia e hora'
                    : asap?.expected_start
                      ? `previsão por volta de ${clock(asap.expected_start)}`
                      : asap
                        ? 'sem previsão nas próximas 24 h'
                        : '—'}
                </Typography>
              </Box>
              {locked && asap?.expected_start && (
                <Alert
                  severity="info"
                  action={
                    <Button color="inherit" size="small" onClick={bookAfterLock}>
                      Marcar
                    </Button>
                  }
                >
                  O projeto está em uso até {clock(asap.expected_start)}. Dá para marcar a sessão a partir daí.
                </Alert>
              )}
              {mode === 'asap' && !locked && asap?.expected_start && asap.reason !== 'free' && WAIT_REASON[asap.reason] && (
                <Typography variant="body2" color="text.secondary">
                  ({WAIT_REASON[asap.reason]})
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary">
                {internet === true &&
                  'Com internet: a sessão pode enviar dados do projeto para fora; cada conexão fica registrada. '}
                {internet === false && 'Sem internet: pacotes vêm dos espelhos internos e o git não alcança repositórios remotos. '}
                Continua ligada com a aba fechada. Avisamos 30 min antes do fim.
                {mode === 'scheduled' ? ` Até ${limits.weekly_scheduled_hours} h marcadas por semana.` : ''}
              </Typography>
              {error && <Alert severity="error">{error}</Alert>}
              <Button
                variant="contained"
                size="large"
                disabled={!ready}
                loading={sending}
                loadingPosition="start"
                onClick={() => void submit()}
              >
                {mode === 'scheduled'
                  ? sending ? 'Marcando sessão…' : 'Marcar sessão'
                  : sending ? 'Pedindo sessão…' : 'Pedir sessão'}
              </Button>
            </CardContent>
          </Card>
        </Box>
      </Box>
    </LocalizationProvider>
  )
}
