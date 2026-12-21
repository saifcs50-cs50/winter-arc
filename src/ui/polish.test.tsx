import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Transport } from '../core/sync.ts'
import { createStore, SETTINGS_RECORD, type Store } from '../core/store.ts'
import { memoryStorage } from '../test/setup.ts'
import { App } from './App.tsx'

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const noHub: Transport = async () => {
  throw new Error('no hub')
}
const hub: Transport = async (state) => state

function started(arcStart: string): Store {
  const store = createStore({ storage: memoryStorage(), devicePrefix: 'mac' })
  store.set(SETTINGS_RECORD, 'arcStart', arcStart)
  return store
}

function open(store: Store, today: string, transport: Transport = noHub) {
  window.history.replaceState(null, '', `/?today=${today}`)
  return render(<App store={store} platform="mac" transport={transport} />).container
}

const goTo = (tab: string) => fireEvent.click(screen.getByText(tab, { selector: '.tab' }))
const chartTitles = (c: HTMLElement) => [...c.querySelectorAll('.chart-card h3')].map((h) => h.textContent)

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('ResizeObserver', NoopResizeObserver)
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no hub in tests')))
  vi.stubGlobal('scrollTo', () => {})
})
afterEach(cleanup)

describe('sync chip', () => {
  test('stays hidden while no hub was ever reached', async () => {
    const c = open(started('2026-10-01'), '2026-12-21')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(c.querySelector('.sync-chip')).toBeNull()
  })

  test('appears once the hub answers', async () => {
    const c = open(started('2026-10-01'), '2026-12-21', hub)
    await vi.waitFor(() => expect(c.querySelector('.sync-chip')).not.toBeNull())
  })
})

describe('singular day', () => {
  test('Arc and Review say "1 day", not "1 days"', () => {
    const store = started('2026-12-21')
    for (const field of ['salah.fajr', 'salah.dhuhr', 'salah.asr', 'salah.maghrib', 'salah.isha']) {
      store.set('day/2026-12-21', field, true)
    }
    const c = open(store, '2026-12-21')
    goTo('Arc')
    expect(c.textContent).not.toMatch(/\b1 days\b/)
    goTo('Review')
    expect(c.textContent).not.toMatch(/\b1 days\b/)
    expect(c.textContent).toMatch(/of 1 day\b/)
  })
})

describe('Review with little data', () => {
  test('a new arc shows no empty chart cards, only one line about them', () => {
    const c = open(started('2026-12-21'), '2026-12-21')
    goTo('Review')
    expect(chartTitles(c)).toEqual(['Core rules kept'])
    expect(c.querySelector('.charts-note')!.textContent).toContain('Weight')
  })

  test('a chart appears once it has something to draw', () => {
    const store = started('2026-12-15')
    store.set('day/2026-12-21', 'studyHours', 3)
    store.set('day/2026-12-21', 'mood', 7)
    const c = open(store, '2026-12-21')
    goTo('Review')
    expect(chartTitles(c)).toEqual(['Daily completion', 'Core rules kept', 'Study hours', 'Energy and mood'])
  })
})

describe('web and Mac hints', () => {
  test('says that only Android reads screen time', () => {
    const c = open(started('2026-10-01'), '2026-12-21')
    expect(c.textContent).toContain('Only the Android app can read it by itself')
  })

  test('the preview banner can be closed', () => {
    const c = open(started('2026-10-01'), '2026-12-21')
    expect(c.textContent).toContain('Previewing')
    fireEvent.click(screen.getByRole('button', { name: 'Hide preview notice' }))
    expect(c.textContent).not.toContain('Previewing')
  })
})
