import type { CSSProperties } from 'react'
import { memo } from 'react'
import { monthShort, moneyShort } from '../format'
import { cn } from '../ui'

const REST = '#8a8a85'

/** Кольцо расходов по категориям. Строится из настоящих сумм. */
export const Donut = memo(({ items, fmt, total }: { items: { key: string, name: string, value: number, color: string }[], fmt: (n: number) => string, total: number }) => {
  const r = 52
  const c = 2 * Math.PI * r
  const top = items.slice(0, 6)
  const rest = items.slice(6).reduce((s, i) => s + i.value, 0)
  const parts = rest > 0 ? [...top, { key: 'rest', name: 'Остальное', value: rest, color: REST }] : top
  let offset = 0

  return (
    <div className="flex flex-col items-center gap-4">
      <figure className="relative m-0 aspect-square w-48" aria-label={`Расходы за месяц: ${fmt(total)}`}>
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={r} fill="none" strokeWidth="12" className="stroke-surface-2" />
          {total > 0 && parts.map((p) => {
            const len = (p.value / total) * c
            const el = (
              <circle
                key={p.key}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                strokeWidth="12"
                strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${c}`}
                strokeDashoffset={-offset}
                style={{ stroke: p.color }}
                className="transition-all duration-500"
              />
            )
            offset += len
            return el
          })}
        </svg>
        <figcaption className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-muted">Расходы</span>
          <strong className="text-lg font-semibold tabular-nums">{fmt(total)}</strong>
        </figcaption>
      </figure>
      <ul className="flex w-full flex-col gap-2">
        {parts.map(p => (
          <li key={p.key} className="flex items-center gap-3 text-sm">
            <span className="size-2.5 shrink-0 rounded-full bg-(--c)" style={{ '--c': p.color } as CSSProperties} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="font-medium tabular-nums">{fmt(p.value)}</span>
            <span className="w-9 text-right text-xs text-muted tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
})

/** Доходы и расходы по месяцам. */
export const MonthBars = memo(({ months, current, onPick }: {
  months: { month: string, income: number, expense: number }[]
  current: string
  onPick: (m: string) => void
}) => {
  const max = Math.max(1, ...months.flatMap(m => [m.income, m.expense]))
  return (
    <div className="grid h-44 grid-cols-6 gap-1.5" role="list" aria-label="Доходы и расходы по месяцам">
      {months.map(m => (
        <button
          key={m.month}
          type="button"
          role="listitem"
          aria-current={m.month === current}
          onClick={() => onPick(m.month)}
          aria-label={`${monthShort(m.month)}: доходы ${moneyShort(m.income)}, расходы ${moneyShort(m.expense)}`}
          className={cn('flex flex-col gap-1.5 rounded-sm px-0.5 pt-1.5 pb-0.5', m.month === current && 'bg-surface-2')}
        >
          <span className="flex flex-1 items-end justify-center gap-0.5">
            <span className="min-h-0.5 w-2.5 rounded-t-sm bg-income transition-all duration-500" style={{ height: `${(m.income / max) * 100}%` }} />
            <span className="min-h-0.5 w-2.5 rounded-t-sm bg-expense transition-all duration-500" style={{ height: `${(m.expense / max) * 100}%` }} />
          </span>
          <span className={cn('text-center text-xs', m.month === current ? 'font-semibold text-fg' : 'text-muted')}>{monthShort(m.month)}</span>
        </button>
      ))}
    </div>
  )
})

export function Progress({ value, max }: { value: number, max: number }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <span className="block h-full rounded-full bg-saving transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}
