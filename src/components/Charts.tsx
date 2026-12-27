import type { CSSProperties, ReactNode } from 'react'
import { memo } from 'react'
import { REST_COLOR } from '../format'
import { cn } from '../ui'
import { IconChevronRight } from './Icons'

const W = 360
const H = 232
const CX = W / 2
const CY = H / 2
const R = 52
const GAP = 17 // минимальное расстояние между подписями по вертикали

interface Part { key: string, name: string, value: number, color: string, parts?: { key: string, name: string, value: number }[] }

const short = (s: string) => (s.length > 10 ? `${s.slice(0, 9)}…` : s)

/** Подписи-выноски: справа и слева от кольца, без наложений. */
function layoutLabels(parts: Part[], total: number) {
  let acc = 0
  const items = parts.map((p) => {
    const mid = ((acc + p.value / 2) / total) * Math.PI * 2 - Math.PI / 2
    acc += p.value
    const cos = Math.cos(mid)
    const sin = Math.sin(mid)
    return {
      p,
      right: cos >= 0,
      x1: CX + (R + 9) * cos,
      y1: CY + (R + 9) * sin,
      x2: CX + (R + 18) * cos,
      y2: CY + (R + 18) * sin,
      y: CY + (R + 18) * sin,
    }
  })
  for (const side of [true, false]) {
    const list = items.filter(i => i.right === side).sort((a, b) => a.y - b.y)
    for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + GAP)
    const over = (list.at(-1)?.y ?? 0) - (H - 8)
    if (over > 0) {
      list[list.length - 1].y -= over
      for (let i = list.length - 2; i >= 0; i--) list[i].y = Math.min(list[i].y, list[i + 1].y - GAP)
    }
  }
  return items
}

/** Кольцо расходов по категориям с выносками. Строится из настоящих сумм. */
export const Donut = memo(({ items, fmt, total, icon }: { items: Part[], fmt: (n: number) => string, total: number, icon: (id: string) => ReactNode }) => {
  const c = 2 * Math.PI * R
  const top = items.slice(0, 6)
  const rest = items.slice(6).reduce((s, i) => s + i.value, 0)
  const parts = rest > 0 ? [...top, { key: 'rest', name: 'Другое', value: rest, color: REST_COLOR, parts: items.slice(6) }] : top
  const labels = total > 0 ? layoutLabels(parts, total) : []
  const pct = (v: number) => Math.round((v / total) * 100)
  let offset = 0

  return (
    <div className="flex flex-col items-center gap-4">
      <figure className="relative m-0 w-full max-w-md" aria-label={`Расходы за месяц: ${fmt(total)}`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" aria-hidden="true">
          <g className="origin-center animate-ring transform-fill">
          <g transform={`rotate(-90 ${CX} ${CY})`}>
            <circle cx={CX} cy={CY} r={R} fill="none" strokeWidth="14" className="stroke-surface-2" />
            {total > 0 && parts.map((p) => {
              const len = (p.value / total) * c
              const el = (
                <circle
                  key={p.key}
                  cx={CX}
                  cy={CY}
                  r={R}
                  fill="none"
                  strokeWidth="14"
                  strokeDasharray={`${Math.max(len - 2, 0.5)} ${c}`}
                  strokeDashoffset={-offset}
                  style={{ stroke: p.color }}
                  className="transition-all duration-500"
                />
              )
              offset += len
              return el
            })}
          </g>
          </g>
          {labels.map(({ p, right, x1, y1, x2, y2, y }) => {
            const xEnd = right ? CX + R + 28 : CX - R - 28
            return (
              // сдвиг через dy: Safari не применяет dominant-baseline к вложенным tspan
              <g key={p.key} className="animate-fade">
                <polyline points={`${x1},${y1} ${x2},${y2} ${xEnd},${y}`} fill="none" strokeWidth="1" style={{ stroke: p.color }} />
                <circle cx={x1} cy={y1} r="2" style={{ fill: p.color }} />
                <text x={right ? xEnd + 4 : xEnd - 4} y={y} dy="0.35em" textAnchor={right ? 'start' : 'end'} className="fill-fg text-sm">
                  {right
                    ? (
                        <>
                          {short(p.name)}
                          <tspan className="fill-muted">{` ${pct(p.value)}%`}</tspan>
                        </>
                      )
                    : (
                        <>
                          <tspan className="fill-muted">{`${pct(p.value)}% `}</tspan>
                          {short(p.name)}
                        </>
                      )}
                </text>
              </g>
            )
          })}
          <text x={CX} y={CY - 9} textAnchor="middle" className="fill-muted text-xs">Расходы</text>
          <text x={CX} y={CY + 10} textAnchor="middle" className="fill-fg text-sm font-semibold tabular-nums">{fmt(total)}</text>
        </svg>
      </figure>
      <ul className="flex w-full flex-col">
        {parts.map((p) => {
          const row = (
            <>
              <span className="size-2.5 shrink-0 rounded-full bg-(--c)" style={{ '--c': p.color } as CSSProperties} aria-hidden="true" />
              <span className="flex min-w-0 flex-1 items-center gap-1">
                <span className="truncate">{p.name}</span>
                {!!p.parts?.length && <span className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-90"><IconChevronRight /></span>}
              </span>
              <span className="font-medium tabular-nums">{fmt(p.value)}</span>
              <span className="w-9 text-right text-xs text-muted tabular-nums">{pct(p.value)}%</span>
            </>
          )
          if (!p.parts?.length)
            return <li key={p.key} className="flex min-h-8 items-center gap-3 text-sm">{row}</li>
          // из чего сложилась сумма: подкатегории, а у «Другого» — остальные категории
          return (
            <li key={p.key} className="text-sm">
              <details className="group">
                <summary className="flex min-h-8 cursor-pointer list-none items-center gap-3">{row}</summary>
                <ul className="flex animate-enter flex-col gap-1.5 py-1.5 pl-5.5 text-muted">
                  {p.parts.map(s => (
                    <li key={s.key} className="flex items-center gap-3">
                      <span className="flex min-w-0 flex-1 items-center gap-2 pl-2">
                        {icon(s.key)}
                        <span className="truncate">{s.name}</span>
                      </span>
                      <span className="tabular-nums">{fmt(s.value)}</span>
                      <span className="w-9 text-right text-xs tabular-nums">{pct(s.value)}%</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )
        })}
      </ul>
    </div>
  )
})

const BAR = { saving: 'bg-saving', expense: 'bg-expense', fg: 'bg-fg' } as const

export function Progress({ value, max, tone = 'saving', label }: { value: number, max: number, tone?: keyof typeof BAR, label?: string }) {
  // план 0%: любая трата — уже полная полоса
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : value > 0 ? 100 : 0
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <span className={cn('block h-full rounded-full transition-all duration-500', BAR[tone])} style={{ width: `${pct}%` }} />
    </div>
  )
}
