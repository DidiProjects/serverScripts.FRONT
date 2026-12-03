import { clockText, durationProblem, durationText, isoDuration, minutesOf, parseClock } from './duration'

test('hh:mm reads and writes', () => {
  expect(parseClock('03:30')).toBe(210)
  expect(parseClock('3:30')).toBe(210)
  expect(parseClock('0330')).toBe(210)
  expect(parseClock('03:75')).toBeNull()
  expect(parseClock('três')).toBeNull()
  expect(clockText(210)).toBe('03:30')
  expect(clockText(720)).toBe('12:00')
})

test('ISO 8601 durations both ways', () => {
  expect(isoDuration(210)).toBe('PT3H30M')
  expect(isoDuration(120)).toBe('PT2H')
  expect(isoDuration(45)).toBe('PT45M')
  expect(minutesOf('PT3H30M')).toBe(210)
  expect(minutesOf('PT2H')).toBe(120)
  expect(minutesOf('PT45M')).toBe(45)
  expect(() => minutesOf('3 horas')).toThrow()
  // Whole days, as Pydantic writes them: the admin's 24 h maximum arrived as P1D.
  expect(minutesOf('P1D')).toBe(1440)
  expect(minutesOf('P1DT2H30M')).toBe(1590)
  expect(minutesOf('P2D')).toBe(2880)
  expect(() => minutesOf('P')).toThrow()
  expect(() => minutesOf('PT')).toThrow()
})

test('words for a duration and the reasons a typed one is refused', () => {
  expect(durationText(210)).toBe('3 h 30 min')
  expect(durationText(45)).toBe('45 min')
  expect(durationText(120)).toBe('2 h')
  expect(durationProblem(210, 60, 720)).toBeNull()
  expect(durationProblem(200, 60, 720)).toMatch(/15 minutos/)
  expect(durationProblem(30, 60, 720)).toMatch(/Entre 01:00 e 12:00/)
  expect(durationProblem(null, 60, 720)).toMatch(/horas:minutos/)
})
