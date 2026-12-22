import { describe, expect, test } from 'vitest'
import { PRAYER_LOCATION } from './config.ts'
import { formatTime } from './prayer.ts'
import { buildAlarms, buildReminders, buildSchedule, clock, scheduleSignature } from './reminders.ts'
import { DEFAULT_SETTINGS, type Settings } from './rules.ts'

const deen: Settings = { ...DEFAULT_SETTINGS, edition: 'deen' }
const standard: Settings = { ...DEFAULT_SETTINGS, edition: 'standard', wakeTime: '06:00' }
const before = new Date(2026, 8, 30)

describe('deen reminders', () => {
  test('gives 8 reminders a day with unique ids', () => {
    const list = buildReminders('2026-10-01', before, deen, 3)
    expect(list).toHaveLength(24)
    expect(new Set(list.map((r) => r.id)).size).toBe(24)
  })

  test('skips reminders that are already in the past', () => {
    const list = buildReminders('2026-10-01', new Date('2026-10-01T13:00:00+03:00'), deen, 1)
    expect(list.map((r) => r.title.split(' ·')[0])).toEqual(['Asr', 'Maghrib', 'Isha', 'Tick your day', 'Screens off', 'Lights out'])
  })

  test('uses the night plan times in the bodies', () => {
    const lights = buildReminders('2026-10-01', before, deen, 1).find((r) => r.title === 'Lights out')!
    // The city is added when the tests run on another clock than Mecca's.
    expect(lights.body).toMatch(/^Tahajjud alarm at 4:28 AM( Mecca time)?\. That's your 7 hours\.$/)
  })

  test('keeps ids stable between rebuilds so rescheduling replaces rather than duplicates', () => {
    const a = buildReminders('2026-10-01', before, deen, 2).map((r) => r.id)
    const b = buildReminders('2026-10-02', before, deen, 1).map((r) => r.id)
    expect(a.slice(8)).toEqual(b)
  })

  test('sets one Tahajjud alarm per night, 30 minutes before the next Fajr', () => {
    const [alarm] = buildAlarms('2026-10-01', before, deen, 1)
    expect(formatTime(alarm.at, PRAYER_LOCATION.timeZone)).toBe('04:28')
    expect(alarm.title).toBe('Tahajjud')
    expect(alarm.body).toMatch(/^Fajr is at 4:58 AM( Mecca time)?\.$/)
  })
})

describe('standard reminders', () => {
  test('has no prayer reminders, only the night routine', () => {
    const list = buildReminders('2026-10-01', before, standard, 1)
    expect(list.map((r) => r.title)).toEqual(['Tick your day', 'Screens off', 'Lights out'])
    expect(list.at(-1)!.body).toBe("Wake-up alarm at 6:00 AM. That's your 7 hours.")
  })

  test('rings the wake-up alarm at the chosen time, or not at all when switched off', () => {
    const [alarm] = buildAlarms('2026-10-01', before, standard, 1)
    expect([alarm.at.getDate(), alarm.at.getHours(), alarm.at.getMinutes()]).toEqual([2, 6, 0])
    expect(alarm.title).toBe('Wake up')
    expect(buildAlarms('2026-10-01', before, { ...standard, wakeAlarm: false }, 3)).toEqual([])
  })
})

describe('the schedule sent to the phone', () => {
  test("rebuilding just after midnight keeps this morning's Tahajjud alarm", () => {
    const { alarms } = buildSchedule('2026-10-02', new Date('2026-10-02T00:10:00+03:00'), deen)
    expect(formatTime(alarms[0].at, PRAYER_LOCATION.timeZone)).toBe('04:28')
    expect(alarms[0].at.toISOString()).toBe('2026-10-02T01:28:00.000Z')
  })

  test('keeps the prayers left in the location when the device is already on the next date', () => {
    // 01:00 on 2 Oct in Auckland is 15:00 on 1 Oct in Mecca: Asr, Maghrib and Isha are still to come.
    const { reminders } = buildSchedule('2026-10-02', new Date('2026-10-01T15:00:00+03:00'), deen)
    expect(reminders.filter((r) => r.channel === 'prayer').slice(0, 3).map((r) => r.title.split(' ')[0])).toEqual(['Asr', 'Maghrib', 'Isha'])
  })
})

describe('times written in a reminder', () => {
  const fajr = new Date('2026-12-22T02:34:00Z')

  test('name the city only when the phone reads another clock', () => {
    expect(clock(fajr, 'Asia/Riyadh', 'Asia/Riyadh')).toBe('5:34 AM')
    expect(clock(fajr, 'Asia/Riyadh', 'Asia/Kolkata')).toBe('5:34 AM Mecca time')
  })
})

describe('scheduleSignature', () => {
  const day = '2027-01-10'
  const base = scheduleSignature(day, deen, 'Asia/Riyadh')

  test('stays the same while nothing that moves a reminder changes', () => {
    expect(scheduleSignature(day, { ...deen, socialApps: [], arcStart: day }, 'Asia/Riyadh')).toBe(base)
  })

  test('changes with the day, the wake-up time, the device zone and the prayer location', () => {
    const london = { name: 'London', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London' }
    const others = [
      scheduleSignature('2027-01-11', deen, 'Asia/Riyadh'),
      scheduleSignature(day, { ...deen, wakeTime: '04:15' }, 'Asia/Riyadh'),
      scheduleSignature(day, deen, 'Europe/London'),
      scheduleSignature(day, deen, 'Asia/Riyadh', london),
    ]
    expect(new Set([base, ...others]).size).toBe(5)
  })
})
