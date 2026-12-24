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

/** The balances the user typed: those that differ from the stored ones. Empty object: nothing to keep. */
export function changedBalances(values, stored) {
  return Object.fromEntries(Object.entries(values).filter(([id, v]) => v !== (stored[id] ?? '')))
}

/** A draft over the stored balances. Accounts that are gone or archived since are left out. */
export function applyBalances(stored, changed) {
  return Object.fromEntries(Object.entries(stored).map(([id, v]) => [id, typeof changed?.[id] === 'string' ? changed[id] : v]))
}
