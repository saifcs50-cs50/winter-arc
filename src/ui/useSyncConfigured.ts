import { useRef } from 'react'
import type { SyncStatus } from '../core/sync.ts'
import { loadPairing } from '../platform/transports.ts'
import type { Platform } from './AppContext.tsx'

const SYNCED_KEY = 'wa.synced-once'

function hasSyncedBefore(): boolean {
  try {
    return localStorage.getItem(SYNCED_KEY) === '1'
  } catch {
    return false
  }
}

function rememberSynced(): void {
  try {
    localStorage.setItem(SYNCED_KEY, '1')
  } catch {
    // Without storage the chip simply stays hidden until the next successful sync.
  }
}

/**
 * Sync is "set up" once the phone has a pairing code, or the Mac page has reached its hub at least once.
 * Before that, a status like "Sync error" only worries a new visitor who never asked for sync.
 */
export function useSyncConfigured(platform: Platform, status: SyncStatus): boolean {
  const seenOk = useRef(false)
  if (status.kind === 'ok') {
    if (!seenOk.current) rememberSynced()
    seenOk.current = true
  }
  if (platform === 'phone') return loadPairing() !== null
  return seenOk.current || hasSyncedBefore()
}
