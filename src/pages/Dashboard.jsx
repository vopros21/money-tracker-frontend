import { useEffect, useState, Fragment } from 'react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import api from '../api'
import s from './Dashboard.module.css'

const PERIODS = [
  { label: '1M', days: 30 },
  { label: '3M', days: 90 },
  { label: '6M', days: 180 },
  { label: '1Y', days: 365 },
  { label: 'All', days: null },
]

const fmt = n => '€' + Number(n ?? 0).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
const fmtDelta = n => (n >= 0 ? '+' : '') + fmt(n)

// Builds a y-axis with "nice" evenly spaced ticks (step = 1/2/2.5/5 × 10^n),
// a domain snapped to that step, and a label formatter whose precision
// follows the step, so every label shows the tick's exact value.
function niceAxis(values, { count = 5, includeZero = false, pad = 0 } = {}) {
  const nums = values.filter(v => Number.isFinite(v))
  if (!nums.length) return {}
  let min = Math.min(...nums)
  let max = Math.max(...nums)
  if (includeZero) { min = Math.min(0, min); max = Math.max(0, max) }
  if (min === max) {
    const d = Math.abs(min) * 0.05 || 10
    min -= d; max += d
  }
  const span = max - min
  min -= span * pad
  max += span * pad
  if (includeZero && min + span * pad >= 0) min = Math.max(0, min)

  const rawStep = (max - min) / (count - 1)
  const mag = 10 ** Math.floor(Math.log10(rawStep))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rawStep)
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)))

  const useK = Math.max(Math.abs(lo), Math.abs(hi)) >= 10000
  const unit = useK ? 1000 : 1
  const decimals = (String(Number((step / unit).toPrecision(6))).split('.')[1] || '').length
  const format = v => '€' + (v / unit).toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (useK ? 'k' : '')

  return { domain: [lo, hi], ticks, tickFormatter: format, interval: 0 }
}
function ChartCard({ title, delta, children }) {
  return (
    <div className={s.chartCard}>
      <div className={s.chartTitle}>
        {title}
        {delta}
      </div>
      {children}
    </div>
  )
}

function DeltaBadge({ value, goodWhenNegative = false, suffix = 'this week' }) {
  if (value === undefined || value === null || value === 0) return null
  const isGood = goodWhenNegative ? value < 0 : value > 0
  return (
    <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 400, color: isGood ? '#22c55e' : '#ef4444' }}>
      {fmtDelta(value)} {suffix}
    </span>
  )
}
const tooltipStyle = {
  contentStyle: { background: '#1E1E26', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 8, fontSize: 12 },
  labelStyle: { color: '#9090A8' },
  itemStyle: { color: '#E8E8F0' },
}

// SVG icons for known restricted account types, matched by name substring
const RESTRICTED_ICONS = [
  {
    match: ['meal', 'food', 'lunch', 'refeição'],
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.55 }}>
        {/* Fork and knife */}
        <line x1="8" y1="2" x2="8" y2="22" />
        <path d="M5 2v6a3 3 0 0 0 6 0V2" />
        <line x1="16" y1="2" x2="16" y2="22" />
      </svg>
    ),
  },
  {
    match: ['medic', 'health', 'medicine', 'pharma', 'benefit', 'saúde'],
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.55 }}>
        {/* Cross / plus */}
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <line x1="12" y1="8" x2="12" y2="16" />
        <line x1="8" y1="12" x2="16" y2="12" />
      </svg>
    ),
  },
]

function getRestrictedIcon(name) {
  if (!name) return null
  const lower = name.toLowerCase()
  for (const entry of RESTRICTED_ICONS) {
    if (entry.match.some(kw => lower.includes(kw))) return entry.icon
  }
  return null
}

const longDate = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })

// Where the liquid balance is heading at the end of the month (GET /api/dashboard/projection).
function Projection({ data }) {
  if (!data) return null
  const why = {
    no_data: 'Add your first balances to see a projection.',
    stale: `The last update of all accounts is from ${longDate(data.last_update)}. Update the balances to see a projection.`,
    few_updates: `A projection needs ${data.days_needed} days of updates; there are ${data.days_covered} so far.`,
    sparse_updates: `Updates of all accounts are typically ${data.typical_gap_days} days apart. A projection needs one at least every ${data.max_gap_days} days, or it can’t tell when bills fall.`,
    uneven_updates: `A projection needs ${data.days_needed} comparable days; there are ${data.days_covered}. Days around a new account, or without an update of every account, can’t be compared.`,
  }
  return (
    <div className={s.hero} data-testid="projection">
      <div className={s.heroItem}>
        <div className={s.heroLabel}>Liquid balance on {longDate(data.month_end)}, projected</div>
        {data.available ? (
          <>
            <div className={s.heroNumber}>about {fmt(data.estimate)}</div>
            <div className={s.delta} style={{ color: 'var(--text3)' }}>
              {fmt(data.low)} if a big bill such as the rent is still to come, up to {fmt(data.high)} if it’s paid. The estimate takes {fmt(data.daily_spending)} a day from {longDate(data.last_update)}, bills averaged in. Income you haven’t logged yet isn’t included.
            </div>
          </>
        ) : (
          <div className={s.delta} style={{ color: 'var(--text3)' }}>{why[data.reason] ?? 'No projection available.'}</div>
        )}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null)
  const [projection, setProjection] = useState(null)
  const [snapshots, setSnapshots] = useState([])
  const [incomes, setIncomes] = useState([])
  const [period, setPeriod] = useState(PERIODS[0])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/api/dashboard/summary').then(r => setSummary(r.data))
    // Optional: an API without this endpoint just leaves the card out.
    api.get('/api/dashboard/projection').then(r => setProjection(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    const to = new Date().toISOString().slice(0, 10)
    const from = period.days
      ? new Date(Date.now() - period.days * 86400000).toISOString().slice(0, 10)
      : null

    const qs = (base) => from ? `${base}from=${from}&to=${to}` : `${base}to=${to}`

    // Show the spinner while a new period loads; intentional, not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    Promise.all([
      api.get(qs('/api/snapshots/history?')),
      // Raw income entries (not the weekly-bucketed /summary endpoint) —
      // we need each entry's actual received_at so it can be matched to
      // the snapshot interval it really falls in, see cashflowData below.
      api.get(qs('/api/incomes?')),
    ]).then(([sRes, iRes]) => {
      setSnapshots(sRes.data.snapshots)
      // NOTE: confirm this matches the actual response shape of
      // GET /api/incomes — adjust the key below if it differs
      // (e.g. r.data.data instead of r.data.incomes).
      setIncomes(iRes.data.incomes ?? iRes.data.data ?? [])
    }).finally(() => setLoading(false))
  }, [period])

  // Build chart data: group snapshots by date
  const chartData = (() => {
    const byDate = {}
    for (const s of snapshots) {
      const d = s.recorded_at?.slice(0, 10) ?? s.recorded_at
      if (!byDate[d]) byDate[d] = { date: d, netWorth: 0, liquid: 0, invest: 0, debt: 0 }
      const b = parseFloat(s.balance)
      if (s.type === 'credit' || s.type === 'debt') {
        byDate[d].netWorth -= b
        byDate[d].debt += b
      } else {
        byDate[d].netWorth += b
      }
      if (s.type === 'debit' || s.type === 'cash') byDate[d].liquid += b
      if (s.type === 'investment') byDate[d].invest += b
    }
    return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date))
  })()

  // Diff the first and last point of the currently-rendered period so the
  // Investments/Debt badges track the selected tab instead of a fixed
  // "this week" number from the summary endpoint.
  const periodDelta = (key) => {
    if (chartData.length < 2) return undefined
    return chartData[chartData.length - 1][key] - chartData[0][key]
  }
  const investPeriodDelta = periodDelta('invest')
  const debtPeriodDelta = periodDelta('debt')

  // Income vs implied expenses, per snapshot interval.
  // "Week" in the underlying formula really just means "since the last
  // snapshot" — snapshots aren't taken on a fixed weekly cadence, so income
  // is summed by matching each entry's received_at to the actual date range
  // between two consecutive snapshots, rather than to a calendar week bucket.
  // The first chart point is skipped (no prior snapshot to diff against, so
  // expenses can't be computed for it).
  const cashflowData = (() => {
    return chartData.map((d, i) => {
      if (i === 0) return null
      const prevDate = chartData[i - 1].date
      const inc = incomes
        .filter(inc => {
          const rd = inc.received_at?.slice(0, 10) ?? inc.received_at
          return rd > prevDate && rd <= d.date
        })
        .reduce((sum, inc) => sum + parseFloat(inc.amount), 0)
      const expenses = Math.max(0, chartData[i - 1].liquid + inc - d.liquid)
      return { date: d.date, income: inc, expenses }
    }).filter(Boolean)
  })()

  // Investments will sit under €1k for a while, so don't force €k formatting
  // (that's what was rounding everything down to "€0k"). Switch formats once
  // the balance is actually large enough for €k to be legible.
  const netWorthAxis = niceAxis(chartData.map(d => d.netWorth))
  const liquidAxis = niceAxis(chartData.map(d => d.liquid), { includeZero: true })
  const investAxis = niceAxis(chartData.map(d => d.invest), { pad: 0.05 })
  const cashflowAxis = niceAxis(cashflowData.flatMap(d => [d.income, d.expenses]), { includeZero: true })
  const debtAxis = niceAxis(chartData.map(d => d.debt))

  const shortDate = d => {
    if (!d) return ''
    const dt = new Date(d)
    return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }

  return (
    <div>
      {/* Hero — main numbers */}
      <div className={s.hero}>
        <div className={s.heroItem}>
          <div className={s.heroLabel}>Net worth</div>
          <div className={`${s.heroNumber} ${(summary?.net_worth ?? 0) >= 0 ? s.green : s.red}`}>
            {fmt(summary?.net_worth)}
          </div>
          {summary?.net_worth_delta !== undefined && (
            <div className={`${s.delta} ${summary.net_worth_delta >= 0 ? s.green : s.red}`}>
              {fmtDelta(summary.net_worth_delta)} from last week
            </div>
          )}
        </div>
        <div className={s.heroDivider} />
        <div className={s.heroItem}>
          <div className={s.heroLabel}>Liquid balance</div>
          <div className={s.heroNumber}>{fmt(summary?.liquid)}</div>
          {summary?.liquid_delta !== undefined && (
            <div className={`${s.delta} ${summary.liquid_delta >= 0 ? s.green : s.red}`}>
              {fmtDelta(summary.liquid_delta)} from last week
            </div>
          )}
        </div>
        <div className={s.heroDivider} />
        <div className={s.heroItem}>
          <div className={s.heroLabel}>Implied expenses</div>
          <div className={`${s.heroNumber} ${s.red}`}>{fmt(summary?.implied_expenses)}</div>
          <div className={s.delta} style={{ color: 'var(--text3)' }}>
            {summary?.last_update ? `week ending ${shortDate(summary.last_update)}` : '—'}
          </div>
        </div>
      </div>

      <Projection data={projection} />

      {/* Restricted accounts — one card each, only shown if any exist */}
      {summary?.restricted?.length > 0 && (
        <div className={s.hero}>
          {summary.restricted.map((r, i) => (
            <Fragment key={r.name}>
              {i > 0 && <div className={s.heroDivider} />}
              <div className={s.heroItem}>
                <div className={s.heroLabel} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  {getRestrictedIcon(r.name)}
                  {r.name}
                </div>
                <div className={s.heroNumber}>{fmt(r.balance)}</div>
                <div className={s.delta} style={{ color: 'var(--text3)' }}>restricted</div>
              </div>
            </Fragment>
          ))}
        </div>
      )}

      {/* Period tabs */}
      <div className={s.tabs}>
        {PERIODS.map(p => (
          <button
            key={p.label}
            className={`${s.tab} ${period.label === p.label ? s.tabActive : ''}`}
            onClick={() => setPeriod(p)}
          >{p.label}</button>
        ))}
      </div>

      {loading ? (
        <div className={s.loading}>Loading charts…</div>
      ) : (
        <>
          <div className={s.grid2}>
            <ChartCard title="Net worth">
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} {...netWorthAxis} width={56} />
                  <Tooltip formatter={v => fmt(v)} labelFormatter={shortDate} {...tooltipStyle} />
                  <Line type="monotone" dataKey="netWorth" stroke="#22c55e" strokeWidth={2} dot={false} name="Net worth" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Liquid balance">
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} {...liquidAxis} width={56} />
                  <Tooltip formatter={v => fmt(v)} labelFormatter={shortDate} {...tooltipStyle} />
                  <Line type="monotone" dataKey="liquid" stroke="#94a3b8" strokeWidth={2} dot={false} name="Liquid" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Investments" delta={<DeltaBadge value={investPeriodDelta} suffix={period.label} />}>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={chartData}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} />
                  <YAxis {...investAxis} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} width={56} />
                  <Tooltip formatter={v => fmt(v)} labelFormatter={shortDate} {...tooltipStyle} />
                  <Line type="monotone" dataKey="invest" stroke="#3b82f6" strokeWidth={2} dot={false} name="Investments" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Income vs implied expenses">
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={cashflowData} barGap={2}>
                  <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} {...cashflowAxis} width={56} />
                  <Tooltip formatter={v => fmt(v)} labelFormatter={shortDate} {...tooltipStyle} />
                  <Bar dataKey="income" fill="rgba(34,197,94,0.75)" radius={[3, 3, 0, 0]} name="Income" />
                  <Bar dataKey="expenses" fill="rgba(239,68,68,0.7)" radius={[3, 3, 0, 0]} name="Expenses" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <ChartCard title="Debt level" delta={<DeltaBadge value={debtPeriodDelta} goodWhenNegative suffix={period.label} />}>
            <ResponsiveContainer width="100%" height={130}>
              <LineChart data={chartData}>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} />
                <YAxis {...debtAxis} tick={{ fontSize: 11, fill: '#55556A' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip formatter={v => fmt(v)} labelFormatter={shortDate} {...tooltipStyle} />
                {chartData.length > 0 && (
                  <ReferenceLine
                    y={chartData[0].debt}
                    stroke="#55556A"
                    strokeDasharray="3 3"
                    ifOverflow="extendDomain"
                  />
                )}
                <Line type="monotone" dataKey="debt" stroke="#ef4444" strokeWidth={2} dot={false} name="Debt" />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </>
      )}
    </div>
  )
}
