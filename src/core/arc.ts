import type { DateKey } from './dates.ts'
import type { SyncState } from './merge.ts'

/** The app's first arc, from when its dates were fixed. */
export const FIRST_ARC_START: DateKey = '2026-10-01'
/** The start date became a choice on this day, so ticks on earlier days belong to the first arc. */
const CHOICE_ADDED: DateKey = '2026-12-22'
/** The phone fills these in by itself, also for yesterday, so they don't show that anyone used the app. */
export const AUTOMATIC_FIELDS: ReadonlySet<string> = new Set(['socialMin', 'socialSrc'])
const DAY_PREFIX = 'day/'

/**
 * The start date for data that has none saved. It is worked out from the synced days and never written,
 * so both devices reach the same answer and a new phone can't overwrite the dates of a paired Mac.
 */
export function impliedArcStart(state: SyncState): DateKey | null {
  const usedBefore = Object.entries(state).some(
    ([record, fields]) =>
      record.startsWith(DAY_PREFIX) &&
      record.slice(DAY_PREFIX.length) < CHOICE_ADDED &&
      Object.keys(fields).some((name) => !AUTOMATIC_FIELDS.has(name)),
  )
  return usedBefore ? FIRST_ARC_START : null
}
