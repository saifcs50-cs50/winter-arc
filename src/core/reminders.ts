import { addDays, daysBetween, type DateKey } from './dates.ts'
import { PRAYER_LOCATION, type PrayerLocation } from './config.ts'
import { planNight } from './night.ts'
import { formatTime12, hasTime, isSameClock, prayerTimes, PRAYERS } from './prayer.ts'
import type { Settings } from './rules.ts'

export interface Reminder {
  id: number
  at: Date
  title: string
  body: string
  channel: 'prayer' | 'night'
}

/** Reminders are rebuilt on every app open, so a rolling window keeps us under Android's 500-alarm cap. */
export const REMINDER_WINDOW_DAYS = 21

/** Bump when an update must redo reminders on first open (v4: also redone when the zone or location changes). */
const REMINDER_SCHEME = 'v4'

const ID_EPOCH: DateKey = '2026-01-01'
const SLOTS_PER_DAY = 10
const TICK_SLOT = 5
const SCREENS_SLOT = 6
const LIGHTS_SLOT = 7
const ALARM_SLOT = 9

const PRAYER_BODIES: Record<string, string> = {
  fajr: 'Pray Fajr on time, then your morning adhkar.',
  dhuhr: 'Time for Dhuhr.',
  asr: 'Pray Asr, then your evening adhkar.',
  maghrib: 'Time for Maghrib.',
  isha: 'Time for Isha.',
}

function reminderId(key: DateKey, slot: number): number {
  return daysBetween(ID_EPOCH, key) * SLOTS_PER_DAY + slot
}

/** A time on the clock it belongs to, named when the phone's own clock reads differently. */
export function clock(at: Date, timeZone: string | undefined, deviceZone?: string): string {
  const time = formatTime12(at, timeZone)
  return timeZone === undefined || !hasTime(at) || isSameClock(at, timeZone, deviceZone) ? time : `${time} ${PRAYER_LOCATION.name} time`
}

function prayerReminders(key: DateKey): Reminder[] {
  const times = prayerTimes(key)
  return PRAYERS.map((p, slot) => ({
    id: reminderId(key, slot),
    at: times[p.id],
    title: `${p.name} · ${clock(times[p.id], PRAYER_LOCATION.timeZone)}`,
    body: PRAYER_BODIES[p.id],
    channel: 'prayer',
  }))
}

function nightReminders(key: DateKey, settings: Settings): Reminder[] {
  const night = planNight(key, settings)
  const alarmName = night.wakeLabel === 'Tahajjud' ? 'Tahajjud alarm' : 'Wake-up alarm'
  return [
    {
      id: reminderId(key, TICK_SLOT),
      at: night.tickReminder,
      title: 'Tick your day',
      body: `Log today before screens go off at ${clock(night.screensOff, night.timeZone)}.`,
      channel: 'night',
    },
    {
      id: reminderId(key, SCREENS_SLOT),
      at: night.screensOff,
      title: 'Screens off',
      body: `Phone away. Lights out at ${clock(night.lightsOut, night.timeZone)}.`,
      channel: 'night',
    },
    {
      id: reminderId(key, LIGHTS_SLOT),
      at: night.lightsOut,
      title: 'Lights out',
      body: `${alarmName} at ${clock(night.wake, night.timeZone)}. That's your 7 hours.`,
      channel: 'night',
    },
  ]
}

export function buildReminders(fromKey: DateKey, now: Date, settings: Settings, days = REMINDER_WINDOW_DAYS): Reminder[] {
  return Array.from({ length: days }, (_, i) => {
    const key = addDays(fromKey, i)
    return settings.edition === 'deen' ? [...prayerReminders(key), ...nightReminders(key, settings)] : nightReminders(key, settings)
  })
    .flat()
    .filter((r) => r.at.getTime() > now.getTime())
}

/** The morning alarm after each night; it rings like a real alarm clock. */
export function buildAlarms(fromKey: DateKey, now: Date, settings: Settings, days = REMINDER_WINDOW_DAYS): Reminder[] {
  if (settings.edition === 'standard' && !settings.wakeAlarm) return []
  return Array.from({ length: days }, (_, i) => {
    const key = addDays(fromKey, i)
    const night = planNight(key, settings)
    const body =
      night.wakeLabel === 'Tahajjud'
        ? `Fajr is at ${clock(prayerTimes(addDays(key, 1)).fajr, night.timeZone)}.`
        : 'Time to get up. Your Winter Arc day starts now.'
    return { id: reminderId(key, ALARM_SLOT), at: night.wake, title: night.wakeLabel, body, channel: 'night' as const }
  }).filter((a) => a.at.getTime() > now.getTime())
}

/**
 * Everything to schedule from now on. It starts with yesterday, because last night's alarm can still be ahead
 * just after midnight, and so can yesterday's prayers when the location's date is behind this device's.
 */
export function buildSchedule(today: DateKey, now: Date, settings: Settings): { reminders: Reminder[]; alarms: Reminder[] } {
  const from = addDays(today, -1)
  const days = REMINDER_WINDOW_DAYS + 1
  return { reminders: buildReminders(from, now, settings, days), alarms: buildAlarms(from, now, settings, days) }
}

/** Reminders are redone when this changes. Alarms are set as fixed moments, so a new device zone moves them too. */
export function scheduleSignature(
  today: DateKey,
  { edition, wakeTime, wakeAlarm }: Settings,
  deviceZone: string,
  location: PrayerLocation = PRAYER_LOCATION,
): string {
  const place = [location.name, location.latitude, location.longitude, location.timeZone]
  return [REMINDER_SCHEME, today, edition, wakeTime, wakeAlarm, deviceZone, ...place].join('|')
}

/** What Settings says after rescheduling; the standard edition must never mention prayers. */
export function scheduledMessage(settings: Settings): string {
  if (settings.edition === 'deen') return 'Reminders and Tahajjud alarms set for the next 3 weeks.'
  return settings.wakeAlarm ? 'Reminders and wake-up alarms set for the next 3 weeks.' : 'Reminders set for the next 3 weeks. The wake-up alarm is off.'
}
