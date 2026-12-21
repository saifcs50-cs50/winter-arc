import { describe, expect, test } from 'vitest'
import { PRAYER_LOCATION, type PrayerLocation } from './config.ts'
import { dateKeyIn, formatTime, formatTime12, isSameClock, offsetLabel, prayerTimes, PRAYERS } from './prayer.ts'

const hm = (d: Date) => formatTime(d, PRAYER_LOCATION.timeZone)
const minutes = (d: Date, zone: string) => formatTime(d, zone).split(':').map(Number).reduce((h, m) => h * 60 + m)

const NEW_YORK: PrayerLocation = { name: 'New York', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' }
const LONDON: PrayerLocation = { name: 'London', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London' }
const AUCKLAND: PrayerLocation = { name: 'Auckland', latitude: -36.8485, longitude: 174.7633, timeZone: 'Pacific/Auckland' }
const APIA: PrayerLocation = { name: 'Apia', latitude: -13.8333, longitude: -171.7667, timeZone: 'Pacific/Apia' }
const KIRITIMATI: PrayerLocation = { name: 'Kiritimati', latitude: 1.8721, longitude: -157.4278, timeZone: 'Pacific/Kiritimati' }
const HONOLULU: PrayerLocation = { name: 'Honolulu', latitude: 21.3069, longitude: -157.8583, timeZone: 'Pacific/Honolulu' }

// Regression values from the adhan library for the default location (Mecca, UTC+3).
describe('prayer times for the default location (Karachi method, Shafi Asr)', () => {
  test('match the expected times for 1 Oct 2026', () => {
    const t = prayerTimes('2026-10-01')
    expect(hm(t.fajr)).toBe('04:58')
    expect(hm(t.dhuhr)).toBe('12:11')
    expect(hm(t.asr)).toBe('15:33')
    expect(hm(t.maghrib)).toBe('18:09')
    expect(hm(t.isha)).toBe('19:22')
  })

  test('lists the five prayers in order', () => {
    expect(PRAYERS.map((p) => p.id)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'])
  })
})

describe('times are shown on the clock of the place', () => {
  const instant = new Date('2026-12-22T02:34:00Z')

  test('not on the clock of the device', () => {
    expect(formatTime12(instant, 'Asia/Riyadh')).toBe('5:34 AM')
    expect(formatTime12(instant, 'Asia/Kolkata')).toBe('8:04 AM')
    expect(formatTime12(instant, 'America/New_York')).toBe('9:34 PM')
  })

  test('writes midnight as 00:00 and 12:00 AM', () => {
    const midnight = new Date('2026-12-21T21:00:00Z')
    expect(formatTime(midnight, 'Asia/Riyadh')).toBe('00:00')
    expect(formatTime12(midnight, 'Asia/Riyadh')).toBe('12:00 AM')
  })

  test('labels the offset, including half hours and daylight saving', () => {
    expect(offsetLabel(instant, 'Asia/Riyadh')).toBe('GMT+3')
    expect(offsetLabel(instant, 'Asia/Kolkata')).toBe('GMT+5:30')
    expect(offsetLabel(instant, 'Europe/London')).toBe('GMT')
    expect(offsetLabel(new Date('2026-07-01T12:00:00Z'), 'Europe/London')).toBe('GMT+1')
  })

  test('knows when two zones read the same', () => {
    expect(isSameClock(instant, 'Asia/Riyadh', 'Asia/Kuwait')).toBe(true)
    expect(isSameClock(instant, 'Asia/Riyadh', 'Asia/Kolkata')).toBe(false)
  })
})

describe('daylight saving', () => {
  test.each([
    ['New York, clocks go forward on 14 Mar 2027', NEW_YORK, '2027-03-13', '2027-03-14', 60],
    ['London, clocks go forward on 28 Mar 2027', LONDON, '2027-03-27', '2027-03-28', 60],
    ['New York, clocks go back on 1 Nov 2026', NEW_YORK, '2026-10-31', '2026-11-01', -60],
  ])('%s: every prayer moves an hour on the clock', (_name, place, before, after, shift) => {
    const a = prayerTimes(before, place)
    const b = prayerTimes(after, place)
    for (const { id } of PRAYERS) {
      const moved = minutes(b[id], place.timeZone) - minutes(a[id], place.timeZone)
      expect(Math.abs(moved - shift)).toBeLessThanOrEqual(4)
    }
  })
})

describe('the date line', () => {
  test.each([APIA, KIRITIMATI, AUCKLAND, HONOLULU, PRAYER_LOCATION])('$name gets the times of the date asked for', (place) => {
    for (const key of ['2026-11-03', '2026-12-31', '2027-01-01', '2027-02-11', '2027-07-01']) {
      const t = prayerTimes(key, place)
      for (const { id } of PRAYERS) expect(`${id} ${dateKeyIn(t[id], place.timeZone)}`).toBe(`${id} ${key}`)
      const noon = minutes(t.dhuhr, place.timeZone)
      expect(noon).toBeGreaterThan(11 * 60)
      expect(noon).toBeLessThan(14 * 60)
    }
  })
})

describe('the device clock', () => {
  test('follows the device into another time zone while the app stays open', () => {
    const before = process.env.TZ
    const at = new Date('2026-12-22T03:00:00Z')
    try {
      process.env.TZ = 'Asia/Riyadh'
      expect(formatTime(at)).toBe('06:00')
      process.env.TZ = 'Asia/Kolkata'
      expect(formatTime(at)).toBe('08:30')
      expect(offsetLabel(at)).toBe('GMT+5:30')
    } finally {
      process.env.TZ = before
    }
  })
})
