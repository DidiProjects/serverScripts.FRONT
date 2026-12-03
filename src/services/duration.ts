/** Durations as the person types them (hh:mm) and as the API takes them (ISO 8601, PT3H30M), in
 * steps of 15 minutes (serverScripts.API docs/API.md, section 4). */

export const STEP_MINUTES = 15

/** Minutes from "hh:mm" (or "h:mm", "hhmm"); null when it is not a time. */
export function parseClock(text: string): number | null {
  const match = /^\s*(\d{1,2}):?(\d{2})\s*$/.exec(text)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (minutes > 59) return null
  return hours * 60 + minutes
}

/** "hh:mm" from minutes. */
export function clockText(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** ISO 8601 duration from minutes: PT3H30M, PT45M, PT2H. */
export function isoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`
}

/** Minutes from an ISO 8601 duration. The API writes whole days with D: 24 h comes as "P1D" and
 * 26 h as "P1DT2H" (Pydantic), which broke the session form when the admin's maximum was 24 h. */
export function minutesOf(iso: string): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso)
  if (!match || iso === 'P' || iso.endsWith('T')) throw new Error(`not a duration: ${iso}`)
  const [, days, hours, minutes, seconds] = match
  return Number(days ?? 0) * 1440 + Number(hours ?? 0) * 60 + Number(minutes ?? 0) + Math.round(Number(seconds ?? 0) / 60)
}

/** "3 h 30 min", "45 min", "2 h". */
export function durationText(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Why a typed duration is refused, or null when it is fine. */
export function durationProblem(minutes: number | null, min: number, max: number): string | null {
  if (minutes === null) return 'Use horas:minutos, por exemplo 02:30.'
  if (minutes % STEP_MINUTES) return 'Em passos de 15 minutos (00, 15, 30 ou 45).'
  if (minutes < min || minutes > max) return `Entre ${clockText(min)} e ${clockText(max)}.`
  return null
}
