const when = at => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const button = { background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', color: 'inherit', cursor: 'pointer' }

/** Without onRestore the draft is already in the form; with it, the draft is only offered. */
export default function DraftNotice({ at, onDiscard, onRestore, disabled = false }) {
  return (
    <p role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', margin: '0 0 1rem', fontSize: 13, color: 'var(--text2)' }}>
      {onRestore
        ? `Newer balances may have been saved since you typed yours on ${when(at)}. The form shows the saved ones. Restore puts yours back in the form; nothing is saved until you press Save snapshot.`
        : `Restored what you typed on ${when(at)}. It isn’t saved yet.`}
      {onRestore && <button type="button" onClick={onRestore} disabled={disabled} style={button}>Restore</button>}
      <button type="button" onClick={onDiscard} disabled={disabled} style={button}>Discard</button>
    </p>
  )
}
