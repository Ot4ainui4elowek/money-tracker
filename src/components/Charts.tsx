import { colorFor, money, monthShort, moneyShort } from '../format'

/** Кольцо расходов по категориям. Строится из настоящих сумм. */
export function Donut({ items, currency, total }: { items: { name: string, value: number }[], currency: string, total: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  // Больше 6 категорий — хвост сворачиваем в «Остальное»
  const top = items.slice(0, 6)
  const rest = items.slice(6).reduce((s, i) => s + i.value, 0)
  const parts = rest > 0 ? [...top, { name: 'Остальное', value: rest }] : top
  let offset = 0

  return (
    <div className="donut-wrap">
      <figure className="donut" aria-label={`Расходы за месяц: ${money(total, currency)}`}>
        <svg viewBox="0 0 120 120" role="img" aria-hidden="true">
          <circle cx="60" cy="60" r={r} className="donut-track" />
          {total > 0 && parts.map((p) => {
            const len = (p.value / total) * c
            const el = (
              <circle
                key={p.name}
                cx="60"
                cy="60"
                r={r}
                className="donut-seg"
                stroke={p.name === 'Остальное' ? '#94a3b8' : colorFor(p.name)}
                strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${c}`}
                strokeDashoffset={-offset}
              />
            )
            offset += len
            return el
          })}
        </svg>
        <figcaption>
          <span className="muted small">Расходы</span>
          <strong>{money(total, currency)}</strong>
        </figcaption>
      </figure>
      <ul className="legend">
        {parts.map(p => (
          <li key={p.name}>
            <span className="legend-dot" style={{ background: p.name === 'Остальное' ? '#94a3b8' : colorFor(p.name) }} aria-hidden="true" />
            <span className="legend-name">{p.name}</span>
            <span className="legend-val">{money(p.value, currency)}</span>
            <span className="legend-pct muted">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Доходы и расходы по месяцам. */
export function MonthBars({ months, current, onPick }: {
  months: { month: string, income: number, expense: number }[]
  current: string
  onPick: (m: string) => void
}) {
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expense]))
  return (
    <div className="bars" role="list" aria-label="Доходы и расходы по месяцам">
      {months.map(m => (
        <button
          key={m.month}
          type="button"
          role="listitem"
          className="bar-col"
          aria-current={m.month === current}
          onClick={() => onPick(m.month)}
          aria-label={`${monthShort(m.month)}: доходы ${moneyShort(m.income)}, расходы ${moneyShort(m.expense)}`}
        >
          <span className="bar-pair">
            <span className="bar bar-income" style={{ height: `${(m.income / max) * 100}%` }} />
            <span className="bar bar-expense" style={{ height: `${(m.expense / max) * 100}%` }} />
          </span>
          <span className="bar-label">{monthShort(m.month)}</span>
        </button>
      ))}
    </div>
  )
}

export function Progress({ value, max }: { value: number, max: number }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <span style={{ width: `${pct}%` }} />
    </div>
  )
}
