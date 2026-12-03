import type { CSSProperties } from 'react'
import type { Account, AccountView, Data } from '../store'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { colorVar, isColorKey, money, symbolOf } from '../format'
import { iconOf } from '../icons'
import { ACCOUNT_SIZES, accountFlows, balance, balanceSeries, convert, todayISO, viewOf } from '../store'
import { cn } from '../ui'
import { IconEye, IconEyeOff, IconSavings, IconStar } from './Icons'

const AMOUNT = { 'sm': 'text-base', 'md': 'text-lg', 'lg': 'text-2xl', 'xl': 'text-3xl', '2xl': 'text-4xl', '3xl': 'text-5xl' } as const
const WEIGHT = { bold: 'font-semibold tracking-tight', light: 'font-light tracking-tight', mono: 'font-mono font-medium' } as const
const ALIGN = { start: 'items-start text-left', center: 'items-center text-center', end: 'items-end text-right' } as const

const k1 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

/** Сумма с выбранным округлением: точно, без копеек или в тысячах. */
function amount(data: Data, value: number, code: string, round: Required<AccountView>['round'], signed = false): string {
  if (round === 'exact')
    return money(data, value, code, signed)
  const sign = signed && value > 0 ? '+' : ''
  const text = round === 'k' && Math.abs(value) >= 1000 ? `${k1.format(value / 1000)} тыс` : whole.format(Math.round(value))
  return `${sign}${text} ${symbolOf(data, code)}`
}

/** Линия остатка по дням; масштаб — от своего минимума до максимума. */
function Spark({ points, solid, colored }: { points: number[], solid: boolean, colored: boolean }) {
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const d = points.map((p, i) => `${(i / Math.max(1, points.length - 1)) * 100},${max === min ? 15 : 28 - ((p - min) / span) * 26}`).join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn('mt-1 h-10 w-full', solid ? 'text-on-color' : colored ? 'text-(--c)' : 'text-muted')} aria-hidden="true">
      <polyline points={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/**
 * Счёт на обзоре. Каждая часть вида настраивается у счёта (Account.view): ширина, расположение, размер и начертание суммы,
 * фон, рамка, цвет, иконка, прогресс к цели, график и изменение за месяц, скрытие суммы.
 * view — валюта пересчёта для подписи «≈ …»; preview — вид из формы, ещё не сохранённый.
 */
export function AccountTile({ data, account: a, view, preview, onClick }: {
  data: Data
  account: Account
  view: string
  preview?: AccountView
  onClick?: () => void
}) {
  const v = preview ? viewOf({ ...a, view: preview }) : viewOf(a)
  const b = balance(data, a.id)
  const color = isColorKey(a.color) ? colorVar(a.color!) : ''
  const solid = v.bg === 'solid' && !!color
  const tint = v.bg === 'tint' && !!color
  const big = v.size !== 'md' && v.size !== 'sm'
  // Крупная сумма в узкой плитке не обрезается, а уменьшается на шаг-другой, пока не влезет целиком
  const sumRef = useRef<HTMLElement>(null)
  const [fit, setFit] = useState<typeof v.size>(v.size)
  useLayoutEffect(() => {
    const el = sumRef.current
    if (!el)
      return
    const measure = () => {
      let i = ACCOUNT_SIZES.indexOf(v.size)
      for (; i > 0; i--) {
        el.className = el.className.replace(/\btext-(base|lg|2xl|3xl|4xl|5xl)\b/, AMOUNT[ACCOUNT_SIZES[i]])
        if (el.scrollWidth <= el.clientWidth)
          break
      }
      setFit(ACCOUNT_SIZES[i])
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el.parentElement ?? el)
    return () => ro.disconnect()
  })
  const row = v.layout === 'row'
  const [revealed, setRevealed] = useState(false)
  const hidden = v.privacy && !revealed

  const today = todayISO()
  const monthStart = `${today.slice(0, 8)}01`
  const series = useMemo(() => (v.chart ? balanceSeries(data, a.id, monthStart, today) : []), [v.chart, data, a.id, monthStart, today])
  const flows = useMemo(() => (v.delta ? accountFlows(data, a.id, monthStart, today) : null), [v.delta, data, a.id, monthStart, today])
  const monthName = new Date(`${today}T00:00:00`).toLocaleString('ru', { month: 'long' })
  const muted = solid ? 'text-on-color/70' : 'text-muted'
  const Icon = v.icon ? iconOf(v.icon) : null
  const goal = a.savings && a.target > 0 && v.progress
  const pct = goal ? Math.min(100, Math.max(0, (b / a.target) * 100)) : 0

  const name = (
    <span className={cn('flex max-w-full min-w-0 items-center gap-1.5 font-medium', big && !row ? 'text-base' : 'text-sm', v.layout === 'amount-first' && muted)}>
      {Icon && (
        <span className={cn('grid shrink-0 place-items-center rounded-sm', big ? 'size-8' : 'size-6', solid ? 'bg-on-color/20' : color ? 'bg-(--c)/15 text-(--c)' : 'bg-surface-2')} aria-hidden="true">
          <Icon size={big ? 18 : 14} strokeWidth={1.75} />
        </span>
      )}
      {!Icon && color && !solid && !v.accent && <span className="size-2.5 shrink-0 rounded-full bg-(--c)" aria-hidden="true" />}
      {a.savings && !Icon && <IconSavings />}
      <span className="truncate">{a.name}</span>
      {a.id === data.defaultAccountId && <IconStar />}
    </span>
  )

  const sum = (
    <strong
      ref={sumRef}
      className={cn(
        'max-w-full overflow-hidden whitespace-nowrap tabular-nums transition-colors',
        AMOUNT[fit],
        WEIGHT[v.weight],
        solid ? 'text-on-color' : b < 0 ? 'text-expense' : v.colorText && color ? 'text-(--c)' : a.savings && !color && 'text-saving',
      )}
    >
      {hidden ? `•••• ${symbolOf(data, a.currency)}` : amount(data, b, a.currency, v.round)}
    </strong>
  )

  // Скрытые строки остаются в разметке невидимыми, чтобы плитка не меняла размер при нажатии на глазик
  const approx = a.currency !== view && (
    <span className={cn('tabular-nums', muted, big ? 'text-sm' : 'text-xs', hidden && 'invisible')} aria-hidden={hidden || undefined}>{`≈ ${amount(data, convert(data, b, a.currency, view), view, v.round)}`}</span>
  )

  const extras = (
    <span className={cn('contents', hidden && 'invisible')} aria-hidden={hidden || undefined}>
      {goal && (
        <span className="mt-1 flex w-full flex-col gap-1">
          <span className={cn('block h-1.5 w-full overflow-hidden rounded-full', solid ? 'bg-on-color/25' : 'bg-fg/10')} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Прогресс к цели">
            <span className={cn('block h-full rounded-full transition-all duration-500', solid ? 'bg-on-color' : color ? 'bg-(--c)' : 'bg-saving')} style={{ width: `${pct}%` }} />
          </span>
          <span className={cn('text-xs tabular-nums', muted)}>{`${Math.round(pct)}% из ${amount(data, a.target, a.currency, v.round)}`}</span>
        </span>
      )}
      {flows && (
        <span className={cn('flex flex-wrap gap-x-2 text-xs tabular-nums', muted, row || v.align === 'start' ? 'justify-start' : v.align === 'center' ? 'justify-center' : 'justify-end')}>
          {flows.inc === 0 && flows.out === 0
            ? `без движений за ${monthName}`
            : (
                <>
                  {flows.inc > 0 && <span className={solid ? 'font-medium text-on-color' : 'text-income'} title="Пришло">{`+${amount(data, flows.inc, a.currency, v.round)}`}</span>}
                  {flows.out > 0 && <span className={solid ? 'font-medium text-on-color' : 'text-expense'} title="Ушло">{`−${amount(data, flows.out, a.currency, v.round)}`}</span>}
                  <span>{`за ${monthName}`}</span>
                </>
              )}
        </span>
      )}
      {v.chart && series.length > 1 && <Spark points={series} solid={solid} colored={!!color} />}
    </span>
  )

  return (
    <div className={cn('relative flex min-w-0', v.wide && 'col-span-full')} style={color ? { '--c': color } as CSSProperties : undefined}>
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full min-w-0 flex-col gap-0.5 rounded-lg border transition-[background-color,border-color,color,transform] duration-300 active:scale-98',
        row ? 'items-stretch text-left' : ALIGN[v.align],
        v.privacy && 'pr-12',
        big ? 'gap-1 p-4' : 'p-3.5',
        solid ? 'bg-(--c) text-on-color' : tint ? 'bg-(--c)/10' : v.bg === 'none' ? 'bg-transparent' : 'bg-surface',
        !v.border ? 'border-transparent' : solid ? 'border-(--c)' : tint ? 'border-(--c)/30' : 'border-line',
        v.accent && color && 'border-l-4 border-l-(--c)',
      )}
    >
      {row
        ? (
            <>
              <span className="flex w-full items-center justify-between gap-3">
                {name}
                <span className="flex min-w-0 flex-col items-end">
                  {sum}
                  {approx}
                </span>
              </span>
              {extras}
            </>
          )
        : v.layout === 'amount-first'
          ? (
              <>
                {sum}
                {name}
                {approx}
                {extras}
              </>
            )
          : (
              <>
                {name}
                {sum}
                {approx}
                {extras}
              </>
            )}
      </button>
      {/* глазик: показать или спрятать сумму, не открывая операцию */}
      {v.privacy && (
        <button
          type="button"
          onClick={() => setRevealed(!revealed)}
          aria-label={revealed ? 'Скрыть сумму' : 'Показать сумму'}
          aria-pressed={revealed}
          className={cn(
            'absolute right-2 bottom-2 grid size-8 place-items-center rounded-full transition active:scale-90 after:absolute after:-inset-1',
            solid ? 'bg-on-color/15 text-on-color' : 'bg-fg/10 text-muted hover:text-fg',
          )}
        >
          {revealed ? <IconEyeOff /> : <IconEye />}
        </button>
      )}
    </div>
  )
}
