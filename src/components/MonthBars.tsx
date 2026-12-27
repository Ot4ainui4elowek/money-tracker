import type { CSSProperties } from 'react'
import { monthTitle } from '../format'
import { monthKey, shiftMonth, todayISO } from '../store'
import { cn } from '../ui'

const COUNT = 6
const k1 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })
const compact = (n: number) => (n >= 1000 ? `${k1.format(n / 1000)}к` : k1.format(Math.round(n)))

/** Полгода вокруг выбранного месяца; недавние месяцы — всегда последние полгода, чтобы столбики не прыгали. */
export function monthsAround(month: string): string[] {
  const now = monthKey(todayISO())
  const end = month > now ? month : shiftMonth(month, COUNT - 1) >= now ? now : shiftMonth(month, 2)
  return Array.from({ length: COUNT }, (_, i) => shiftMonth(end, i - COUNT + 1))
}

/** Суммы по месяцам столбиками; нажатие выбирает месяц. color — цвет выбранного столбика. */
export function MonthBars({ items, month, setMonth, fmt, color = 'var(--color-fg)' }: {
  items: { month: string, value: number }[]
  month: string
  setMonth: (m: string) => void
  fmt: (n: number) => string
  color?: string
}) {
  const max = Math.max(...items.map(i => i.value), 0)
  return (
    <div role="group" aria-label="Суммы по месяцам" className="grid grid-cols-6 gap-1.5" style={{ '--c': color } as CSSProperties}>
      {items.map((i) => {
        const on = i.month === month
        const [y, m] = i.month.split('-').map(Number)
        return (
          <button key={i.month} type="button" aria-pressed={on} aria-label={`${monthTitle(i.month)}: ${fmt(i.value)}`} onClick={() => setMonth(i.month)} className="flex min-w-0 flex-col items-center gap-1 text-xs text-muted transition active:scale-95 aria-pressed:font-medium aria-pressed:text-fg">
            <span className="whitespace-nowrap tabular-nums">{i.value > 0 ? compact(i.value) : '–'}</span>
            <span className="flex h-24 w-full items-end">
              <span className={cn('block min-h-1 w-full rounded-sm transition-all duration-500', on ? 'bg-(--c)' : 'bg-muted/30')} style={{ height: `${max > 0 ? (i.value / max) * 100 : 0}%` }} />
            </span>
            <span>{new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')}</span>
          </button>
        )
      })}
    </div>
  )
}
