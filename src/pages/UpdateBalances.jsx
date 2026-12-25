import { useEffect, useState } from 'react'
import api from '../api'
import DraftNotice from '../components/DraftNotice'
import { afterSave, applyBalances, balancesDraft, changedBalances, changedSince, clearDraft, isOutdated, readDraft, restoredDate, serverState, writeDraft } from '../draft'
import s from './UpdateBalances.module.css'

const TYPE_LABELS = { debit: 'Debit', credit: 'Credit', debt: 'Debt', investment: 'Invest', cash: 'Cash', restricted: 'Restricted' }
const TYPE_COLORS = { debit: '#22c55e', credit: '#ef4444', debt: '#f59e0b', investment: '#3b82f6', cash: '#9090A8', restricted: '#a855f7' }

const today = () => new Date().toISOString().slice(0, 10)
const day = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
// What the form shows without a draft; accounts with no snapshot yet are empty.
const formValues = (accounts, state) => Object.fromEntries(accounts.map(a => [a.id, state.values[a.id] ?? '']))

export default function UpdateBalances() {
  const [accounts, setAccounts] = useState([])
  const [server, setServer] = useState(() => serverState([])) // the stored balances the form is based on
  const [values, setValues] = useState({}) // accountId -> string input
  const [recordedAt, setRecordedAt] = useState(today)
  const [draftAt, setDraftAt] = useState(null) // when the restored draft was typed
  const [offer, setOffer] = useState(null) // an outdated draft, waiting for Restore or Discard
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  // Shows the stored balances, with the draft on top unless something newer was saved: then the draft is only offered.
  const show = (accs, state, draft) => {
    const form = formValues(accs, state)
    const restored = applyBalances(form, draft?.data.values)
    const pending = Object.keys(changedBalances(restored, form)).length > 0
    const outdated = pending && isOutdated(draft.data, state)
    setAccounts(accs)
    setServer(state)
    setOffer(outdated ? draft : null)
    setDraftAt(pending && !outdated ? draft.at : null)
    setValues(outdated ? form : restored)
    setRecordedAt(pending && !outdated ? restoredDate(draft.data, state, today()) : today())
  }

  useEffect(() => {
    Promise.all([
      api.get('/api/accounts'),
      api.get('/api/snapshots/latest'),
    ]).then(([aRes, sRes]) => {
      show(aRes.data.accounts.filter(a => a.is_active), serverState(sRes.data.snapshots), readDraft('balances'))
      setLoaded(true)
    }).catch(() => setError('The balances could not be loaded. Reload the page to try again.'))
  }, [])

  // Every change goes to the draft; back at the stored balances there is nothing to keep.
  const edit = (nextValues, nextDate) => {
    setValues(nextValues)
    setRecordedAt(nextDate)
    const changed = changedBalances(nextValues, formValues(accounts, server))
    if (Object.keys(changed).length > 0) writeDraft('balances', balancesDraft(changed, nextDate, server))
    else clearDraft('balances')
  }

  const discard = () => {
    clearDraft('balances')
    setDraftAt(null)
    setOffer(null)
    setValues(formValues(accounts, server))
    setRecordedAt(today())
  }

  // From here on the draft is based on what is stored now.
  const restore = () => {
    edit(applyBalances(formValues(accounts, server), offer.data.values), restoredDate(offer.data, server, today()))
    setDraftAt(offer.at)
    setOffer(null)
  }

  const save = async () => {
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const entries = accounts
        .filter(a => values[a.id] !== '')
        .map(a => ({ account_id: a.id, balance: parseFloat(values[a.id]) }))

      if (entries.length === 0) {
        setError('Enter at least one balance.')
        return
      }

      // The page may have been open while another device saved.
      const now = serverState((await api.get('/api/snapshots/latest')).data.snapshots)
      if (changedSince(server, now)) {
        const changed = changedBalances(values, formValues(accounts, server))
        show(accounts, now, { at: Date.now(), data: balancesDraft(changed, recordedAt, server) })
        setError('Not saved: other balances were saved while this page was open. The form now shows them. Check it and save again.')
        return
      }

      await api.post('/api/snapshots', { recorded_at: recordedAt, entries })
      clearDraft('balances')
      show(accounts, afterSave(server, entries, recordedAt), null)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch {
      setError('Failed to save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  // Before the balances are there an edit would replace the stored draft; during a save it would be lost.
  const locked = !loaded || saving || Boolean(offer)

  return (
    <div className={s.wrap}>
      <div className={s.header}>
        <div>
          <h1 className={s.title}>Update balances</h1>
          <p className={s.sub}>Enter current balances for all accounts. Previous value shown below each input.</p>
        </div>
        <div className={s.dateWrap}>
          <label className={s.dateLabel}>Snapshot date</label>
          <input type="date" value={recordedAt} disabled={locked} onChange={e => edit(values, e.target.value)} style={{ width: 160 }} />
        </div>
      </div>

      {offer && <DraftNotice at={offer.at} onRestore={restore} onDiscard={discard} disabled={saving} />}
      {draftAt && <DraftNotice at={draftAt} onDiscard={discard} disabled={saving} />}
      {recordedAt < server.newest && (
        <p className={s.error}>The newest balances are from {day(server.newest)}. Saving with this date changes older history, not the current balances.</p>
      )}

      <div className={s.card}>
        {accounts.map(a => (
          <div key={a.id} className={s.row}>
            <div className={s.rowLeft}>
              <span className={s.tag} style={{ color: TYPE_COLORS[a.type], background: TYPE_COLORS[a.type] + '18' }}>
                {TYPE_LABELS[a.type]}
              </span>
              <span className={s.name}>{a.name}</span>
            </div>
            <div className={s.rowRight}>
              <div className={s.inputWrap}>
                <span className={s.euro}>€</span>
                <input
                  aria-label={`Balance of ${a.name}`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={values[a.id] ?? ''}
                  disabled={locked}
                  onChange={e => edit({ ...values, [a.id]: e.target.value }, recordedAt)}
                  className={s.balanceInput}
                  placeholder="0"
                />
              </div>
              <div className={s.prev}>
                {server.values[a.id] != null
                  ? `prev: €${Number(server.values[a.id]).toLocaleString('de-DE')}`
                  : 'no previous data'}
              </div>
            </div>
          </div>
        ))}

        {loaded && accounts.length === 0 && (
          <p style={{ color: 'var(--text3)', padding: '1rem 0' }}>No accounts yet. Add some in Accounts.</p>
        )}
      </div>

      {error && <p className={s.error}>{error}</p>}
      {saved && <p className={s.success}>✓ Saved successfully</p>}

      <button className={s.btn} onClick={save} disabled={locked || accounts.length === 0}>
        {saving ? 'Saving…' : 'Save snapshot'}
      </button>
    </div>
  )
}
