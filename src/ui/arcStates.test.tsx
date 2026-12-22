import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createStore, SETTINGS_RECORD, type Store } from '../core/store.ts'
import { memoryStorage } from '../test/setup.ts'
import { App } from './App.tsx'

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const fresh = () => createStore({ storage: memoryStorage(), devicePrefix: 'mac' })

function legacy(): Store {
  const store = fresh()
  store.set('day/2026-10-01', 'r.sleep', true)
  store.set('day/2026-12-20', 'studyHours', 4)
  return store
}

function open(store: Store, today: string) {
  window.history.replaceState(null, '', `/?today=${today}`)
  return render(<App store={store} platform="mac" transport={async (state) => state} />).container
}

// By text, because role queries are slow on pages this size.
const goTo = (tab: string) => fireEvent.click(screen.getByText(tab, { selector: '.tab' }))
const header = (c: HTMLElement) => c.querySelector('.day-line')!.textContent

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', NoopResizeObserver)
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no hub in tests')))
  vi.stubGlobal('scrollTo', () => {})
})
afterEach(cleanup)

describe('existing data', () => {
  test.each([
    ['2026-12-22', 'Day 83 of 92'],
    ['2026-12-31', 'Day 92 of 92'],
    ['2027-01-01', 'Arc complete'],
    ['2027-01-05', 'Arc complete'],
  ])('on %s says "%s" and every tab opens', (today, line) => {
    const c = open(legacy(), today)
    expect(header(c)).toContain(line)
    for (const tab of ['Arc', 'Review', 'Settings', 'Today']) {
      goTo(tab)
      expect(c.textContent!.length).toBeGreaterThan(200)
    }
  })

  test('after the end, Today sums up the arc and offers a new one', () => {
    const c = open(legacy(), '2027-01-05')
    expect(c.textContent).toContain('92 days done')
    expect(c.textContent).toContain('0 of 92 days counted')
    expect(c.textContent).not.toContain('practice day')
    fireEvent.click(screen.getByRole('button', { name: 'Start today' }))
    expect(header(c)).toContain('Day 1 of 92')
    expect(c.textContent).not.toContain('92 days done')
  })

  test('a finished arc counts out of 92 days in the card and the tile, even when started late', () => {
    const late = fresh()
    late.set('day/2026-12-20', 'studyHours', 4)
    const c = open(late, '2027-01-05')
    goTo('Arc')
    expect(c.textContent).toContain('0 of 92 days counted')
    expect(c.querySelector('.tile.hero .value')!.textContent).toBe('0 of 92 days')
  })

  test('starting a new arc keeps every logged day', () => {
    const store = legacy()
    open(store, '2027-01-05')
    fireEvent.click(screen.getByRole('button', { name: 'Start today' }))
    expect(store.values('day/2026-12-20')).toEqual({ studyHours: 4 })
    expect(store.values(SETTINGS_RECORD)).toEqual({ arcStart: '2027-01-05' })
  })

  test('Review opens on the whole arc once it is over', () => {
    open(legacy(), '2027-01-05')
    goTo('Review')
    expect(screen.getByRole('button', { name: 'Whole arc' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('a new user', () => {
  test.each(['2026-12-22', '2026-12-31', '2027-01-01', '2027-01-05'])('on %s is asked for a start day on Today, Arc and Review', (today) => {
    const c = open(fresh(), today)
    expect(header(c)).toContain('Pick your first day')
    for (const tab of ['Today', 'Arc', 'Review']) {
      goTo(tab)
      expect(screen.getByRole('button', { name: 'Start today' })).toBeTruthy()
    }
    goTo('Settings')
    expect(screen.getByLabelText('First day of the arc')).toBeTruthy()
  })

  test('can pick a later day and then sees the countdown', () => {
    const c = open(fresh(), '2027-01-01')
    fireEvent.change(screen.getByLabelText('First day of the arc'), { target: { value: '2027-01-04' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start on 4 January 2027' }))
    expect(header(c)).toContain('Starts in 3 days')
    goTo('Review')
    expect(c.textContent).toContain('The arc starts on 4 January 2027')
  })

  test('cannot save an empty date', () => {
    open(fresh(), '2027-01-01')
    fireEvent.change(screen.getByLabelText('First day of the arc'), { target: { value: '' } })
    expect((screen.getByRole('button', { name: 'Pick a date' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('changing the start in Settings', () => {
  test('has nothing to save until the date changes', () => {
    open(legacy(), '2026-12-22')
    goTo('Settings')
    expect((screen.getByRole('button', { name: 'Current start' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('moves the arc, shows the new dates and leaves Review working', () => {
    const c = open(legacy(), '2026-12-22')
    goTo('Settings')
    expect(c.textContent).toContain('1 October 2026 to 31 December 2026')
    fireEvent.change(screen.getByLabelText('First day of the arc'), { target: { value: '2026-12-21' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start on 21 December 2026' }))
    expect(c.textContent).toContain('21 December 2026 to 22 March 2027')
    expect(header(c)).toContain('Day 2 of 92')
    goTo('Review')
    expect(c.textContent).toContain('Week 1')
  })
})

describe('prayer times on Today', () => {
  test('name the city and its zone', () => {
    const c = open(legacy(), '2026-12-22')
    expect(c.querySelector('.prayer-place')!.textContent).toContain('Mecca time (GMT+3)')
  })
})

test('before the first day, Review waits instead of calling rules missed', () => {
  const store = fresh()
  store.set(SETTINGS_RECORD, 'arcStart', '2027-01-10')
  const c = open(store, '2027-01-05')
  goTo('Review')
  expect(c.textContent).toContain('The arc starts on 10 January 2027')
  expect(c.textContent).not.toContain('Most missed')
  expect(c.textContent).not.toContain('Days counted')
})
