import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBalances, changedBalances, clearDraft, readDraft, writeDraft } from '../src/draft.js'

const DAY = 86400000
const memory = () => {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), size: () => m.size }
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

test('a draft goes over newer stored balances, without accounts that are gone', () => {
  assert.deepEqual(applyBalances({ 1: '10', 2: '25' }, { 1: '11', 9: '99' }), { 1: '11', 2: '25' })
  assert.deepEqual(applyBalances({ 1: '10' }, undefined), { 1: '10' })
})
