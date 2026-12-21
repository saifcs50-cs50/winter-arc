import { arcDayNumber, ARC_DAYS, dayWord, daysBetween, phaseOf } from '../core/dates.ts'
import type { SyncStatus } from '../core/sync.ts'
import { useApp } from './AppContext.tsx'
import { useSyncConfigured } from './useSyncConfigured.ts'

function ago(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`
}

function syncLabel(status: SyncStatus, peer: string): { text: string; tone: string } {
  switch (status.kind) {
    case 'syncing':
      return { text: 'Syncing', tone: 'busy' }
    case 'ok':
      return { text: `Synced ${ago(status.at)}`, tone: 'ok' }
    case 'offline':
      return { text: status.lastOk ? `${peer} offline · ${ago(status.lastOk)}` : `${peer} not found`, tone: 'warn' }
    case 'unpaired':
      return { text: 'Not paired', tone: 'warn' }
    case 'error':
      return { text: 'Sync error', tone: 'warn' }
    default:
      return { text: 'Starting', tone: '' }
  }
}

export function Header() {
  const { today, settings, status, platform, syncNow } = useApp()
  const { arcStart } = settings
  const day = arcDayNumber(today, arcStart)
  const showSync = useSyncConfigured(platform, status)
  const sync = syncLabel(status, platform === 'phone' ? 'Mac' : 'Hub')
  let line
  if (day) {
    line = (
      <>
        Day {day} <small>of {ARC_DAYS} · {phaseOf(day)}</small>
      </>
    )
  } else if (arcStart === null) {
    line = <>Pick your first day</>
  } else if (today < arcStart) {
    const left = daysBetween(today, arcStart)
    line = (
      <>
        Starts in {left} {dayWord(left)}
      </>
    )
  } else {
    line = <>Arc complete</>
  }
  return (
    <header className="header">
      <div className="header-row">
        <div>
          <div className="brand">WINTER ARC</div>
          <div className="day-line">{line}</div>
        </div>
        {showSync && (
          <button className="sync-chip" onClick={syncNow} title={'message' in status ? status.message : 'Sync now'}>
            <span className={`sync-dot ${sync.tone}`} aria-hidden />
            {sync.text}
          </button>
        )}
      </div>
    </header>
  )
}
