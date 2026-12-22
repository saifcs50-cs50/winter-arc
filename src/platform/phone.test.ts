import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../core/rules.ts'
import { createStore } from '../core/store.ts'
import { memoryStorage } from '../test/setup.ts'
import { Native } from './native.ts'
import { refreshSocialMinutes } from './phone.ts'

vi.mock('./native.ts', () => ({
  Native: {
    usageAccess: vi.fn(async () => ({ granted: true })),
    socialMinutes: vi.fn(async () => ({ minutes: 10, perApp: {} })),
  },
}))

const HOUR = 3_600_000
const savedZone = process.env.TZ

beforeEach(() => {
  process.env.TZ = 'America/New_York'
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  process.env.TZ = savedZone
  vi.useRealTimers()
  vi.clearAllMocks()
})

test.each([
  ['23 hours when the clocks go forward', '2027-03-15', 23],
  ['25 hours when they go back', '2027-11-08', 25],
  ['24 hours otherwise', '2027-06-10', 24],
])("yesterday's screen time covers the whole day: %s", async (_, today, hours) => {
  vi.setSystemTime(new Date(`${today}T12:00:00`))
  await refreshSocialMinutes(createStore({ storage: memoryStorage(), devicePrefix: 'phone' }), DEFAULT_SETTINGS, today)
  const [yesterday, sinceMidnight] = vi.mocked(Native.socialMinutes).mock.calls.map(([options]) => options)
  expect((yesterday.to - yesterday.from) / HOUR).toBe(hours)
  expect(yesterday.to).toBe(sinceMidnight.from)
  expect((sinceMidnight.to - sinceMidnight.from) / HOUR).toBe(12)
})
