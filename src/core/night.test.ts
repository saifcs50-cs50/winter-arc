import { describe, expect, test } from 'vitest'
import { planNight } from './night.ts'
import { formatTime } from './prayer.ts'
import { PRAYER_LOCATION, type PrayerLocation } from './config.ts'
import { DEFAULT_SETTINGS, type Settings } from './rules.ts'

const deen: Settings = { ...DEFAULT_SETTINGS, edition: 'deen' }
const standard: Settings = { ...DEFAULT_SETTINGS, edition: 'standard', wakeTime: '06:15' }
const hm = (d: Date) => formatTime(d)
const atLocation = (d: Date) => formatTime(d, PRAYER_LOCATION.timeZone)

describe('deen night plan', () => {
  test('puts Tahajjud 30 min before the next Fajr and lights out 7 h before that, rounded down', () => {
    const plan = planNight('2026-10-01', deen)
    // Fajr on 2 Oct is 04:58, so Tahajjud 04:28, lights out 21:28 rounded down to 21:25.
    expect(plan.timeZone).toBe(PRAYER_LOCATION.timeZone)
    expect(atLocation(plan.wake)).toBe('04:28')
    expect(plan.wakeLabel).toBe('Tahajjud')
    expect(atLocation(plan.lightsOut)).toBe('21:25')
    expect(atLocation(plan.screensOff)).toBe('20:25')
    expect(atLocation(plan.tickReminder)).toBe('20:15')
  })

  test('shifts later as Fajr moves later in December', () => {
    expect(atLocation(planNight('2026-12-30', deen).lightsOut)).toBe('22:05')
  })

  test('keeps 7 real hours of sleep on the night the clocks go forward', () => {
    const newYork: PrayerLocation = { name: 'New York', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' }
    const plan = planNight('2027-03-13', deen, newYork)
    const slept = plan.wake.getTime() - plan.lightsOut.getTime()
    expect(slept).toBeGreaterThanOrEqual(7 * 3_600_000)
    expect(slept).toBeLessThan(7 * 3_600_000 + 5 * 60_000)
    // The clock skips 2 to 3 AM, so the times on the wall look 8 hours apart.
    const minutes = (d: Date) => formatTime(d, newYork.timeZone).split(':').map(Number).reduce((h, m) => h * 60 + m)
    expect(minutes(plan.wake) + 24 * 60 - minutes(plan.lightsOut)).toBeGreaterThanOrEqual(8 * 60)
  })
})

describe('standard night plan', () => {
  test('works back from the wake-up time the user set', () => {
    const plan = planNight('2026-10-01', standard)
    expect(plan.wake.getDate()).toBe(2)
    expect(hm(plan.wake)).toBe('06:15')
    expect(plan.wakeLabel).toBe('Wake up')
    expect(plan.timeZone).toBeUndefined()
    expect(hm(plan.lightsOut)).toBe('23:15')
    expect(hm(plan.screensOff)).toBe('22:15')
  })

  test('always leaves at least 7 hours, in both editions', () => {
    for (const settings of [deen, standard, { ...standard, wakeTime: '05:07' }]) {
      for (const key of ['2026-10-01', '2026-11-15', '2026-12-30']) {
        const plan = planNight(key, settings)
        expect(plan.wake.getTime() - plan.lightsOut.getTime()).toBeGreaterThanOrEqual(7 * 3_600_000)
      }
    }
  })
})
