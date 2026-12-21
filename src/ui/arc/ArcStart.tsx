import { useState } from 'react'
import { ARC_DAYS, arcEnd, ARC_START_MAX, ARC_START_MIN, arcStage, fromKey, isArcStart, type DateKey } from '../../core/dates.ts'
import { arcSummary } from '../../core/score.ts'
import { useApp } from '../AppContext.tsx'

export function longDate(key: DateKey): string {
  return fromKey(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}

function StartPicker({ initial }: { initial: DateKey }) {
  const { today, settings, setSetting } = useApp()
  const [date, setDate] = useState<string>(initial)
  const valid = isArcStart(date)
  const unchanged = date === settings.arcStart

  function buttonLabel(): string {
    if (!valid) return 'Pick a date'
    if (unchanged) return 'Current start'
    return date === today ? 'Start today' : `Start on ${longDate(date)}`
  }

  return (
    <div className="start-picker">
      <input
        className="text-input"
        type="date"
        aria-label="First day of the arc"
        min={ARC_START_MIN}
        max={ARC_START_MAX}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <button className="pill-btn primary" disabled={!valid || unchanged} onClick={() => setSetting('arcStart', date)}>
        {buttonLabel()}
      </button>
    </div>
  )
}

function FinishedSummary() {
  const { today, get, settings } = useApp()
  const summary = arcSummary(today, get, settings)
  return (
    <>
      <h3>{ARC_DAYS} days done</h3>
      <p>
        {summary.counted} of {ARC_DAYS} days counted. Best streak {summary.bestStreak} {summary.bestStreak === 1 ? 'day' : 'days'}, average
        completion {Math.round(summary.averageFraction * 100)}%.
      </p>
      <p>Ready for another {ARC_DAYS}? Everything you logged stays saved under its own date.</p>
    </>
  )
}

/** Shown when no arc is running: a new user picks a first day, a finished arc is summed up and followed by a new one. */
export function ArcStartCard() {
  const { today, settings } = useApp()
  const stage = arcStage(today, settings.arcStart)
  if (stage === 'before' || stage === 'running') return null
  return (
    <div className="card setting section">
      {stage === 'after' ? (
        <FinishedSummary />
      ) : (
        <>
          <h3>Start your {ARC_DAYS} days</h3>
          <p>Pick the first day. You can change it later in Settings.</p>
          <p>Already using Winter Arc on another device? Pair it in Settings first and your dates come with it.</p>
        </>
      )}
      <StartPicker initial={today} />
    </div>
  )
}

export function ArcDatesSetting() {
  const { today, settings } = useApp()
  const { arcStart } = settings
  return (
    <div className="card setting">
      <h3>Arc dates</h3>
      <p>
        {arcStart ? `${longDate(arcStart)} to ${longDate(arcEnd(arcStart))}, ${ARC_DAYS} days.` : `No start day yet. The arc runs ${ARC_DAYS} days from the day you pick.`}{' '}
        Changing the start moves the day count and the calendar on both devices. Logged days stay saved under their own dates.
      </p>
      <StartPicker key={arcStart} initial={arcStart ?? today} />
    </div>
  )
}
