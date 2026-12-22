import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan'
import { addDays, daysBetween, fromKey, type DateKey } from './dates.ts'
import { PRAYER_LOCATION, type PrayerLocation } from './config.ts'

export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'

export const PRAYERS: readonly { id: PrayerId; name: string; arabic: string }[] = [
  { id: 'fajr', name: 'Fajr', arabic: 'الفجر' },
  { id: 'dhuhr', name: 'Dhuhr', arabic: 'الظهر' },
  { id: 'asr', name: 'Asr', arabic: 'العصر' },
  { id: 'maghrib', name: 'Maghrib', arabic: 'المغرب' },
  { id: 'isha', name: 'Isha', arabic: 'العشاء' },
]

export type DayPrayerTimes = Record<PrayerId, Date> & { sunrise: Date }

function params() {
  const p = CalculationMethod.Karachi()
  p.madhab = Madhab.Shafi
  return p
}

function timesFor(key: DateKey, { latitude, longitude }: PrayerLocation): PrayerTimes {
  return new PrayerTimes(new Coordinates(latitude, longitude), fromKey(key), params())
}

/** The times of calendar day `key` at `location`. */
export function prayerTimes(key: DateKey, location: PrayerLocation = PRAYER_LOCATION): DayPrayerTimes {
  let t = timesFor(key, location)
  // adhan goes by longitude, so near the date line (Samoa, Kiribati) it can answer for the day before or after.
  const daysOff = daysBetween(dateKeyIn(t.dhuhr, location.timeZone), key)
  if (daysOff !== 0) t = timesFor(addDays(key, daysOff), location)
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha }
}

/** Shown for a prayer that has no time: inside the polar circles the sun may not rise or set that day. */
const NO_TIME = '—'

export const hasTime = (date: Date): boolean => !Number.isNaN(date.getTime())

const formatters = new Map<string, Intl.DateTimeFormat>()

/** Date and time parts on the clock of `timeZone`, or of this device when it is left out. */
function clockParts(date: Date, timeZone?: string): Record<string, string> {
  // A formatter keeps the zone it was made with and the device's changes with travel, so only named zones are kept.
  const formatter =
    (timeZone ? formatters.get(timeZone) : undefined) ??
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'shortOffset',
    })
  if (timeZone) formatters.set(timeZone, formatter)
  return Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]))
}

export function dateKeyIn(date: Date, timeZone?: string): DateKey {
  const { year, month, day } = clockParts(date, timeZone)
  return `${year}-${month}-${day}`
}

export function formatTime(date: Date, timeZone?: string): string {
  if (!hasTime(date)) return NO_TIME
  const { hour, minute } = clockParts(date, timeZone)
  return `${hour}:${minute}`
}

export function formatTime12(date: Date, timeZone?: string): string {
  if (!hasTime(date)) return NO_TIME
  const { hour, minute } = clockParts(date, timeZone)
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`
}

/** `GMT+3` for Mecca. It follows daylight saving, so it depends on the date. */
export function offsetLabel(date: Date, timeZone?: string): string {
  const label = clockParts(date, timeZone).timeZoneName
  // Newer browsers and Node versions write zero as GMT+0, older ones as GMT.
  return label === 'GMT+0' ? 'GMT' : label
}

/** Whether two zones show the same time at `date`; the second is this device unless given. */
export function isSameClock(date: Date, timeZone: string, other?: string): boolean {
  return offsetLabel(date, timeZone) === offsetLabel(date, other)
}

/** The prayer whose time is next after `now` today, or null once Isha has passed. */
export function nextPrayer(times: DayPrayerTimes, now: Date): PrayerId | null {
  return PRAYERS.find((p) => times[p.id].getTime() > now.getTime())?.id ?? null
}
