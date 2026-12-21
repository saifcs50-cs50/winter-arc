import { describe, expect, test } from 'vitest'
import {
  addDays,
  ARC_DAYS,
  arcDayNumber,
  arcEnd,
  arcKeys,
  arcMonths,
  arcStage,
  arcWeeks,
  fromKey,
  isArcStart,
  phaseOf,
  toKey,
  weekday,
  weekOf,
} from './dates.ts'

const OCT_1 = '2026-10-01'

describe('date keys', () => {
  test('round-trips a local date through its key', () => {
    const key = toKey(new Date(2026, 9, 1, 23, 59))
    expect(key).toBe('2026-10-01')
    expect(toKey(fromKey(key))).toBe('2026-10-01')
  })

  test('adds days across month ends', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-12-31', -92)).toBe('2026-09-30')
  })

  test('reads the weekday with Sunday as 0', () => {
    expect(weekday('2026-10-01')).toBe(4) // Thursday
    expect(weekday('2026-10-04')).toBe(0)
  })
})

describe('an arc that starts on 1 Oct 2026', () => {
  test('runs 92 days to 31 Dec', () => {
    const keys = arcKeys(OCT_1)
    expect(keys).toHaveLength(ARC_DAYS)
    expect(keys[0]).toBe('2026-10-01')
    expect(keys.at(-1)).toBe('2026-12-31')
    expect(arcEnd(OCT_1)).toBe('2026-12-31')
  })

  test('numbers arc days and returns null outside the arc', () => {
    expect(arcDayNumber('2026-10-01', OCT_1)).toBe(1)
    expect(arcDayNumber('2026-12-31', OCT_1)).toBe(92)
    expect(arcDayNumber('2026-09-30', OCT_1)).toBeNull()
    expect(arcDayNumber('2027-01-01', OCT_1)).toBeNull()
  })

  test('names the phase by week: installation, the middle, the close', () => {
    expect(phaseOf(1)).toBe('Installation')
    expect(phaseOf(28)).toBe('Installation')
    expect(phaseOf(29)).toBe('The Middle')
    expect(phaseOf(63)).toBe('The Middle')
    expect(phaseOf(64)).toBe('The Close')
  })

  test('review weeks end on Sunday and the last one ends on 31 Dec', () => {
    expect(weekOf('2026-10-01', OCT_1)).toEqual({ index: 1, start: '2026-10-01', end: '2026-10-04' })
    expect(weekOf('2026-10-05', OCT_1)).toEqual({ index: 2, start: '2026-10-05', end: '2026-10-11' })
    expect(weekOf('2026-12-30', OCT_1)).toEqual({ index: 14, start: '2026-12-28', end: '2026-12-31' })
    expect(weekOf('2026-09-29', OCT_1)).toBeNull()
  })

  test('lists all 14 review weeks', () => {
    expect(arcWeeks(OCT_1)).toHaveLength(14)
  })
})

describe('an arc that starts on another day', () => {
  test('counts 92 days from that day, over a new year and a leap day', () => {
    expect(arcDayNumber('2027-01-05', '2027-01-05')).toBe(1)
    expect(arcEnd('2027-01-05')).toBe('2027-04-06')
    expect(arcEnd('2027-12-15')).toBe('2028-03-15')
  })

  test.each(['2027-01-01', '2027-01-03', '2027-01-04', '2027-02-28', '2027-12-15'])(
    'weeks from %s cover every arc day once, numbered from 1',
    (start) => {
      const weeks = arcWeeks(start)
      expect(weeks.map((w) => w.index)).toEqual(weeks.map((_, i) => i + 1))
      expect(weeks[0].start).toBe(start)
      expect(weeks.at(-1)!.end).toBe(arcEnd(start))
      const covered = weeks.reduce((sum, w) => sum + arcDayNumber(w.end, start)! - arcDayNumber(w.start, start)! + 1, 0)
      expect(covered).toBe(ARC_DAYS)
    },
  )

  test('groups the calendar by real months', () => {
    expect(arcMonths(OCT_1).map((m) => m.length)).toEqual([31, 30, 31])
    const months = arcMonths('2027-01-15')
    expect(months.map((m) => [m[0], m.at(-1)])).toEqual([
      ['2027-01-15', '2027-01-31'],
      ['2027-02-01', '2027-02-28'],
      ['2027-03-01', '2027-03-31'],
      ['2027-04-01', '2027-04-16'],
    ])
  })

  test('knows where today sits', () => {
    expect(arcStage('2026-12-22', null)).toBe('unset')
    expect(arcStage('2026-09-30', OCT_1)).toBe('before')
    expect(arcStage('2026-10-01', OCT_1)).toBe('running')
    expect(arcStage('2026-12-31', OCT_1)).toBe('running')
    expect(arcStage('2027-01-01', OCT_1)).toBe('after')
  })
})

describe('isArcStart', () => {
  test('accepts real calendar days only', () => {
    expect(isArcStart('2027-01-05')).toBe(true)
    expect(isArcStart('2028-02-29')).toBe(true)
    for (const bad of ['2027-02-29', '2027-13-01', '2027-1-5', '0002-01-01', '', null, undefined, 20270105]) expect(isArcStart(bad)).toBe(false)
  })
})
