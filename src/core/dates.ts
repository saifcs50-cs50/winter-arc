/** A local calendar day as `YYYY-MM-DD`. */
export type DateKey = string

export const ARC_DAYS = 92
export const ARC_START_MIN: DateKey = '2020-01-01'
export const ARC_START_MAX: DateKey = '2099-12-31'

const MS_PER_DAY = 86_400_000
const INSTALLATION_LAST_DAY = 28
const MIDDLE_LAST_DAY = 63

/** Where a day sits against the arc; `unset` until a start date is chosen. */
export type ArcStage = 'unset' | 'before' | 'running' | 'after'

export type Phase = 'Installation' | 'The Middle' | 'The Close'

export interface ArcWeek {
  index: number
  start: DateKey
  end: DateKey
}

const pad = (n: number) => String(n).padStart(2, '0')

export const dayWord = (count: number) => (count === 1 ? 'day' : 'days')

export function toKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Noon avoids DST edges, and the Mac might travel. */
export function addDays(key: DateKey, days: number): DateKey {
  const date = fromKey(key)
  return toKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12))
}

export function weekday(key: DateKey): number {
  return fromKey(key).getDay()
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / MS_PER_DAY)
}

/** A real calendar day the arc may start on. Synced values and typed dates are checked with this. */
export function isArcStart(value: unknown): value is DateKey {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return value >= ARC_START_MIN && value <= ARC_START_MAX && toKey(fromKey(value)) === value
}

export function arcEnd(start: DateKey): DateKey {
  return addDays(start, ARC_DAYS - 1)
}

export function arcStage(key: DateKey, start: DateKey | null): ArcStage {
  if (start === null) return 'unset'
  if (key < start) return 'before'
  return key > arcEnd(start) ? 'after' : 'running'
}

export function arcDayNumber(key: DateKey, start: DateKey | null): number | null {
  if (start === null) return null
  const n = daysBetween(start, key) + 1
  return n >= 1 && n <= ARC_DAYS ? n : null
}

export function arcKeys(start: DateKey): DateKey[] {
  return keysInRange(start, arcEnd(start))
}

/** The arc's days split by calendar month; three or four groups depending on the start. */
export function arcMonths(start: DateKey): DateKey[][] {
  const months = new Map<string, DateKey[]>()
  for (const key of arcKeys(start)) {
    const month = key.slice(0, 7)
    months.set(month, [...(months.get(month) ?? []), key])
  }
  return [...months.values()]
}

export function phaseOf(dayNumber: number): Phase {
  if (dayNumber <= INSTALLATION_LAST_DAY) return 'Installation'
  if (dayNumber <= MIDDLE_LAST_DAY) return 'The Middle'
  return 'The Close'
}

/** Review weeks run Monday to Sunday, clipped to the arc, so the review lands on Sunday. */
export function weekOf(key: DateKey, arcStart: DateKey): ArcWeek | null {
  if (arcDayNumber(key, arcStart) === null) return null
  const daysToSunday = (7 - weekday(key)) % 7
  const sunday = addDays(key, daysToSunday)
  const monday = addDays(sunday, -6)
  const start = arcDayNumber(monday, arcStart) === null ? arcStart : monday
  const end = arcDayNumber(sunday, arcStart) === null ? arcEnd(arcStart) : sunday
  const firstSunday = addDays(arcStart, (7 - weekday(arcStart)) % 7)
  const index = daysBetween(firstSunday, sunday) / 7 + 1
  return { index, start, end }
}

export function arcWeeks(arcStart: DateKey): ArcWeek[] {
  const weeks: ArcWeek[] = []
  let key = arcStart
  while (arcDayNumber(key, arcStart) !== null) {
    const week = weekOf(key, arcStart)!
    weeks.push(week)
    key = addDays(week.end, 1)
  }
  return weeks
}

export function keysInRange(start: DateKey, end: DateKey): DateKey[] {
  const count = daysBetween(start, end) + 1
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(start, i))
}
