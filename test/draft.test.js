import assert from 'node:assert/strict'
import test from 'node:test'
import { afterSave, applyBalances, balancesDraft, changedBalances, changedSince, clearDraft, isOutdated, purgeDrafts, readDraft, restoredDate, serverState, writeDraft } from '../src/draft.js'

const DAY = 86400000
const memory = () => {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), size: () => m.size, key: i => [...m.keys()][i] ?? null, get length() { return m.size } }
}

test('a draft comes back with the time it was typed, until it is cleared or 7 days old', () => {
  const storage = memory()
  writeDraft('income', { amount: '12.50' }, { storage, now: 1000 })
  assert.deepEqual(readDraft('income', { storage, now: 1000 + 6 * DAY }), { at: 1000, data: { amount: '12.50' } })
  assert.equal(readDraft('income', { storage, now: 1000 + 7 * DAY }), null)
  assert.equal(storage.size(), 0)
  writeDraft('income', { amount: '1' }, { storage })
  clearDraft('income', { storage })
  assert.equal(readDraft('income', { storage }), null)
})

test('broken or blocked storage never breaks the form', () => {
  const storage = memory()
  for (const bad of ['{', 'null', '5', '{"at":"x","data":{}}', '{"at":1}']) {
    storage.setItem('money-draft:a', bad)
    assert.equal(readDraft('a', { storage }), null, bad)
  }
  const blocked = { getItem() { throw new Error() }, setItem() { throw new Error() }, removeItem() { throw new Error() } }
  writeDraft('a', {}, { storage: blocked })
  clearDraft('a', { storage: blocked })
  assert.equal(readDraft('a', { storage: blocked }), null)
})

test('only typed balances are kept, and an emptied field is a change', () => {
  const stored = { 1: '10', 2: '20', 3: '' }
  assert.deepEqual(changedBalances({ 1: '11', 2: '', 3: '' }, stored), { 1: '11', 2: '' })
  assert.deepEqual(changedBalances(stored, stored), {})
})

test('a draft goes over the stored balances, without accounts that are gone', () => {
  assert.deepEqual(applyBalances({ 1: '10', 2: '25' }, { 1: '11', 9: '99' }), { 1: '11', 2: '25' })
  assert.deepEqual(applyBalances({ 1: '10' }, undefined), { 1: '10' })
})

const snap = (account_id, balance, date) => ({ account_id, balance, recorded_at: `${date}T00:00:00.000Z` })
const BEFORE = serverState([snap(1, '10.00', '2026-12-12'), snap(2, '20.50', '2026-12-12')])

test('the stored state: values as the form shows them, and the newest day', () => {
  assert.deepEqual(BEFORE, { values: { 1: '10', 2: '20.5' }, dates: { 1: '2026-12-12', 2: '2026-12-12' }, newest: '2026-12-12' })
  assert.equal(serverState([]).newest, '')
})

test('a draft is outdated once the server has something newer, also for an account it did not touch', () => {
  const data = balancesDraft({ 1: '11' }, '2026-12-13', BEFORE)
  assert.deepEqual(data, { values: { 1: '11' }, recordedAt: '2026-12-13', base: { 1: '10' }, newest: '2026-12-12' })
  assert.equal(isOutdated(data, BEFORE), false)
  assert.equal(isOutdated(data, serverState([snap(1, '10.00', '2026-12-12'), snap(2, '25.00', '2026-12-19')])), true)
  assert.equal(isOutdated(data, serverState([snap(1, '12.00', '2026-12-12'), snap(2, '20.50', '2026-12-12')])), true) // corrected on the same day
  assert.equal(isOutdated({ values: { 1: '11' }, recordedAt: '2026-12-13' }, BEFORE), true) // typed before drafts kept their base
  assert.equal(isOutdated(balancesDraft({ 3: '5' }, '2026-12-13', BEFORE), BEFORE), false) // an account without a snapshot
})

test('an outdated draft never brings back a date on or before the newest snapshot', () => {
  const after = serverState([snap(1, '10.00', '2026-12-19'), snap(2, '25.00', '2026-12-19')])
  const date = (recordedAt, state) => restoredDate(balancesDraft({ 1: '11' }, recordedAt, BEFORE), state, '2026-12-24')
  assert.equal(date('2026-12-13', after), '2026-12-24')
  assert.equal(date('2026-12-19', after), '2026-12-24')
  assert.equal(date('2026-12-20', after), '2026-12-20')
  assert.equal(date('2026-12-05', BEFORE), '2026-12-05') // nothing newer: the date the user chose
  assert.equal(date('x', BEFORE), '2026-12-24')
})

test('saving: the state follows without a reload, and a save from elsewhere is noticed', () => {
  const saved = afterSave(BEFORE, [{ account_id: 1, balance: 9.5 }, { account_id: 3, balance: 7 }], '2026-12-19')
  assert.deepEqual(saved.values, { 1: '9.5', 2: '20.5', 3: '7' })
  assert.equal(saved.newest, '2026-12-19')
  assert.deepEqual(afterSave(BEFORE, [{ account_id: 1, balance: 9.5 }], '2026-12-05'), BEFORE)
  assert.equal(changedSince(BEFORE, BEFORE), false)
  assert.equal(changedSince(BEFORE, saved), true)
  assert.equal(changedSince(BEFORE, { ...BEFORE, newest: '2026-12-19' }), true)
})

test('expired and broken drafts go when the app starts; fresh ones and other keys stay', () => {
  const storage = memory()
  writeDraft('old', { a: 1 }, { storage, now: 1000 })
  storage.setItem('money-draft:broken', '{')
  writeDraft('fresh', { a: 1 }, { storage, now: 5 * DAY })
  storage.setItem('theme', 'dark')
  purgeDrafts({ storage, now: 1000 + 7 * DAY })
  assert.deepEqual([storage.size(), storage.getItem('theme')], [2, 'dark'])
  assert.ok(readDraft('fresh', { storage, now: 6 * DAY }))
  purgeDrafts({ storage: undefined })
})
