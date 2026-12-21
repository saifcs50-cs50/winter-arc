import { describe, expect, test } from 'vitest'
import { memoryStorage } from '../test/setup.ts'
import { FIRST_ARC_START, impliedArcStart } from './arc.ts'
import { mergeState, type SyncState } from './merge.ts'
import { settingsFrom } from './rules.ts'
import { createStore, SETTINGS_RECORD, type Store } from './store.ts'

const device = (prefix: string, now: number) => createStore({ storage: memoryStorage(), devicePrefix: prefix, now: () => now })
const startOn = (store: Store) => settingsFrom(store.values(SETTINGS_RECORD), 'deen', impliedArcStart(store.getState())).arcStart

/** One full exchange through a hub, phone first, as in the app. */
function syncAll(...stores: Store[]) {
  let hub: SyncState = {}
  for (const store of [...stores, ...stores]) {
    hub = mergeState(hub, store.getState())
    store.mergeRemote(hub)
  }
}

describe('data saved before the start date could be chosen', () => {
  test('keeps its 1 October start', () => {
    const phone = device('phone', 1)
    phone.set('day/2026-11-14', 'r.sleep', true)
    expect(FIRST_ARC_START).toBe('2026-10-01')
    expect(startOn(phone)).toBe('2026-10-01')
  })

  test('is recognised after a day has been logged in the new year too', () => {
    const phone = device('phone', 1)
    phone.set('day/2026-11-14', 'r.sleep', true)
    phone.set('day/2027-01-05', 'r.sleep', true)
    expect(startOn(phone)).toBe('2026-10-01')
  })
})

describe('a new user', () => {
  test('has no start date until they choose one', () => {
    const phone = device('phone', 1)
    expect(startOn(phone)).toBeNull()
    phone.set('day/2027-01-05', 'r.sleep', true)
    expect(startOn(phone)).toBeNull()
  })

  test('is not given the old arc by screen time the phone reads for yesterday', () => {
    const phone = device('phone', 1)
    phone.set('day/2026-12-21', 'socialMin', 30)
    phone.set('day/2026-12-21', 'socialSrc', 'auto')
    expect(startOn(phone)).toBeNull()
  })

  test('ignores a stored start that is not a date', () => {
    const phone = device('phone', 1)
    phone.set(SETTINGS_RECORD, 'arcStart', '2027-02-30')
    expect(startOn(phone)).toBeNull()
  })
})

describe('phone and Mac agree on the dates', () => {
  test('a start chosen on the Mac reaches the phone and beats the old dates', () => {
    const phone = device('phone', 10)
    const mac = device('mac', 20)
    phone.set('day/2026-11-14', 'r.sleep', true)
    mac.set(SETTINGS_RECORD, 'arcStart', '2027-01-05')
    syncAll(phone, mac)
    expect([startOn(phone), startOn(mac)]).toEqual(['2027-01-05', '2027-01-05'])
    expect(phone.values('day/2026-11-14')).toEqual({ 'r.sleep': true })
  })

  test('the later choice wins when both chose while offline', () => {
    const phone = device('phone', 30)
    const mac = device('mac', 20)
    phone.set(SETTINGS_RECORD, 'arcStart', '2027-01-10')
    mac.set(SETTINGS_RECORD, 'arcStart', '2027-01-05')
    syncAll(phone, mac)
    expect([startOn(phone), startOn(mac)]).toEqual(['2027-01-10', '2027-01-10'])
  })

  test('a reinstalled phone takes the old dates from the Mac instead of asking', () => {
    const phone = device('phone', 30)
    const mac = device('mac', 20)
    mac.set('day/2026-11-14', 'r.sleep', true)
    syncAll(phone, mac)
    expect([startOn(phone), startOn(mac)]).toEqual(['2026-10-01', '2026-10-01'])
  })
})
