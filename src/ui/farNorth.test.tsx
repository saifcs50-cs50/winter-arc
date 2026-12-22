import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { buildSchedule } from '../core/reminders.ts'
import { DEFAULT_SETTINGS } from '../core/rules.ts'
import { createStore } from '../core/store.ts'
import { memoryStorage } from '../test/setup.ts'
import { App } from './App.tsx'

vi.mock('../core/config.ts', async (original) => ({
  ...(await original<typeof import('../core/config.ts')>()),
  PRAYER_LOCATION: { name: 'Tromsø', latitude: 69.6492, longitude: 18.9553, timeZone: 'Europe/Oslo' },
}))

beforeEach(() => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no hub in tests')))
  vi.stubGlobal('scrollTo', () => {})
})

// The sun doesn't rise in Tromsø on the first day and doesn't set on the second, so some prayers have no time.
test.each(['2026-12-21', '2027-06-21'])('a day without sunrise or sunset shows a dash for the missing times: %s', (today) => {
  window.history.replaceState(null, '', `/?today=${today}`)
  const store = createStore({ storage: memoryStorage(), devicePrefix: 'mac' })
  const { container } = render(<App store={store} platform="mac" transport={async (state) => state} />)
  const maghrib = screen.getAllByText('Maghrib')[0].parentElement!
  expect(maghrib.textContent).toBe('Maghrib—')
  fireEvent.click(screen.getByText('Settings', { selector: '.tab' }))
  expect(container.textContent).toContain('Tromsø time')
  expect(container.textContent).not.toMatch(/NaN|Invalid/)
})

test('prayers without a time are left out of the reminders and the rest are kept', () => {
  const now = new Date('2026-12-21T00:00:00Z')
  const { reminders, alarms } = buildSchedule('2026-12-21', now, { ...DEFAULT_SETTINGS, edition: 'deen' })
  expect(reminders.some((r) => r.title.startsWith('Dhuhr'))).toBe(true)
  expect(reminders.some((r) => r.title.startsWith('Maghrib'))).toBe(false)
  expect([...reminders, ...alarms].some((r) => /—|NaN/.test(r.title + r.body))).toBe(false)
})
