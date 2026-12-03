import type { CSSProperties } from 'react'
import { memo } from 'react'
import { REST_COLOR } from '../format'

const W = 360
const H = 232
const CX = W / 2
const CY = H / 2
const R = 52
const GAP = 17 // минимальное расстояние между подписями по вертикали

interface Part { key: string, name: string, value: number, color: string }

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
export const Donut = memo(({ items, fmt, total }: { items: Part[], fmt: (n: number) => string, total: number }) => {
  const c = 2 * Math.PI * R
  const top = items.slice(0, 6)
  const rest = items.slice(6).reduce((s, i) => s + i.value, 0)
  const parts = rest > 0 ? [...top, { key: 'rest', name: 'Другое', value: rest, color: REST_COLOR }] : top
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
              <g key={p.key} className="animate-fade">
                <polyline points={`${x1},${y1} ${x2},${y2} ${xEnd},${y}`} fill="none" strokeWidth="1" style={{ stroke: p.color }} />
                <circle cx={x1} cy={y1} r="2" style={{ fill: p.color }} />
                <text x={right ? xEnd + 4 : xEnd - 4} y={y} dominantBaseline="middle" textAnchor={right ? 'start' : 'end'} className="fill-fg text-sm">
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
      <ul className="flex w-full flex-col gap-2">
        {parts.map(p => (
          <li key={p.key} className="flex items-center gap-3 text-sm">
            <span className="size-2.5 shrink-0 rounded-full bg-(--c)" style={{ '--c': p.color } as CSSProperties} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="font-medium tabular-nums">{fmt(p.value)}</span>
            <span className="w-9 text-right text-xs text-muted tabular-nums">{pct(p.value)}%</span>
          </li>
        ))}
      </ul>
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
