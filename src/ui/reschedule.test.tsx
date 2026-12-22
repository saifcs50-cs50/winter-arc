import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createStore } from '../core/store.ts'
import { scheduleReminders } from '../platform/phone.ts'
import { memoryStorage } from '../test/setup.ts'
import { App } from './App.tsx'

vi.mock('../platform/phone.ts', () => ({
  scheduleReminders: vi.fn(async () => 'ok'),
  refreshSocialMinutes: vi.fn(async () => 'ok'),
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(async () => ({ remove: () => {} })) } }))

const savedZone = process.env.TZ

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-10T12:00:00Z'))
})
afterEach(() => {
  cleanup()
  process.env.TZ = savedZone
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function openPhone() {
  const store = createStore({ storage: memoryStorage(), devicePrefix: 'phone' })
  render(<App store={store} platform="phone" transport={async (state) => state} />)
  await new Promise((resolve) => setTimeout(resolve, 0))
  cleanup()
}

test('alarms are redone when the phone changes time zone on the same day, and not on every open', async () => {
  process.env.TZ = 'Asia/Riyadh'
  await openPhone()
  await openPhone()
  expect(scheduleReminders).toHaveBeenCalledTimes(1)
  process.env.TZ = 'Europe/London'
  await openPhone()
  expect(scheduleReminders).toHaveBeenCalledTimes(2)
})
