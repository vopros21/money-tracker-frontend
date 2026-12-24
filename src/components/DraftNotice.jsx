const when = at => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function DraftNotice({ at, onDiscard }) {
  return (
    <p role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', margin: '0 0 1rem', fontSize: 13, color: 'var(--text2)' }}>
      Restored what you typed on {when(at)}. It isn’t saved yet.
      <button type="button" onClick={onDiscard} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', color: 'inherit', cursor: 'pointer' }}>Discard</button>
    </p>
  )
}
