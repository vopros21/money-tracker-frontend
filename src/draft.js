// Unsaved form input, kept in this browser so that a reload or a closed tab doesn't lose it.
// Storage can be missing, full or blocked (private windows): then the form just works without a draft.
const PREFIX = 'money-draft:'
export const MAX_AGE_DAYS = 7

export function readDraft(key, { storage = globalThis.localStorage, now = Date.now() } = {}) {
  try {
    const draft = JSON.parse(storage.getItem(PREFIX + key))
    if (!draft || typeof draft.data !== 'object' || draft.data === null || !(now - draft.at < MAX_AGE_DAYS * 86400000)) {
      storage.removeItem(PREFIX + key)
      return null
    }
    return draft
  } catch {
    clearDraft(key, { storage })
    return null
  }
}

export function writeDraft(key, data, { storage = globalThis.localStorage, now = Date.now() } = {}) {
  try {
    storage.setItem(PREFIX + key, JSON.stringify({ at: now, data }))
  } catch { /* no draft */ }
}

export function clearDraft(key, { storage = globalThis.localStorage } = {}) {
  try {
    storage.removeItem(PREFIX + key)
  } catch { /* no draft */ }
}

/** Removes expired and broken drafts, also those of pages nobody opens. Runs when the app starts. */
export function purgeDrafts({ storage = globalThis.localStorage, now = Date.now() } = {}) {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i))
    for (const k of keys) if (k?.startsWith(PREFIX)) readDraft(k.slice(PREFIX.length), { storage, now })
  } catch { /* no drafts */ }
}

/** What GET /api/snapshots/latest holds: {values: id -> string, dates: id -> day, newest: day or ''}. */
export function serverState(snapshots) {
  const dates = Object.fromEntries(snapshots.map(x => [x.account_id, String(x.recorded_at).slice(0, 10)]))
  return {
    values: Object.fromEntries(snapshots.map(x => [x.account_id, String(parseFloat(x.balance))])),
    dates,
    newest: Object.values(dates).sort().at(-1) ?? '',
  }
}

/** The state after saving `entries` for `day`: a snapshot older than an account's newest changes nothing here. */
export function afterSave(state, entries, day) {
  const newer = entries.filter(e => day >= (state.dates[e.account_id] ?? ''))
  return {
    values: { ...state.values, ...Object.fromEntries(newer.map(e => [e.account_id, String(Math.round(e.balance * 100) / 100)])) },
    dates: { ...state.dates, ...Object.fromEntries(newer.map(e => [e.account_id, day])) },
    newest: day > state.newest ? day : state.newest,
  }
}

/** Has anything been saved elsewhere since `known` was loaded? */
export function changedSince(known, now) {
  return now.newest > known.newest || Object.keys(now.values).some(id => now.values[id] !== known.values[id])
}

/** A draft of balances, with what it was based on: the edited accounts' stored values and the newest snapshot's day. */
export function balancesDraft(changed, recordedAt, state) {
  return { values: changed, recordedAt, base: Object.fromEntries(Object.keys(changed).map(id => [id, state.values[id] ?? ''])), newest: state.newest }
}

/** True when newer balances were saved after the draft was typed, or when the draft doesn't say what it was based on. */
export function isOutdated(data, state) {
  if (typeof data.newest !== 'string' || !data.base) return true
  return state.newest > data.newest || Object.keys(data.values ?? {}).some(id => data.base[id] !== (state.values[id] ?? ''))
}

/** The date for a restored draft. An outdated draft never keeps a date on or before the newest snapshot. */
export function restoredDate(data, state, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.recordedAt)) return today
  return isOutdated(data, state) && data.recordedAt <= state.newest ? today : data.recordedAt
}

/** The balances the user typed: those that differ from the stored ones. Empty object: nothing to keep. */
export function changedBalances(values, stored) {
  return Object.fromEntries(Object.entries(values).filter(([id, v]) => v !== (stored[id] ?? '')))
}

/** A draft over the stored balances. Accounts that are gone or archived since are left out. */
export function applyBalances(stored, changed) {
  return Object.fromEntries(Object.entries(stored).map(([id, v]) => [id, typeof changed?.[id] === 'string' ? changed[id] : v]))
}
