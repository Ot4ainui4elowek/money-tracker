import type { CSSProperties } from 'react'
import type { Account, AccountView, Data } from '../store'
import { colorVar, isColorKey, money } from '../format'
import { balance, convert, viewOf } from '../store'
import { cn } from '../ui'
import { IconSavings, IconStar } from './Icons'

const AMOUNT = { md: 'text-lg', lg: 'text-2xl', xl: 'text-3xl' } as const

/**
 * Счёт на обзоре. Ширина, размер суммы, фон, рамка и цвет суммы настраиваются у каждого счёта (Account.view).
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
  const tint = v.bg === 'tint' && !!color
  const big = v.size !== 'md'
  return (
    <button
      type="button"
      onClick={onClick}
      style={color ? { '--c': color } as CSSProperties : undefined}
      className={cn(
        'flex min-w-0 flex-col items-start gap-0.5 rounded-lg border text-left transition-[background-color,border-color,transform] duration-300 active:scale-98',
        v.wide && 'col-span-full',
        big ? 'gap-1 p-4' : 'p-3.5',
        tint ? 'bg-(--c)/10' : v.bg === 'none' ? 'bg-transparent' : 'bg-surface',
        !v.border ? 'border-transparent' : tint ? 'border-(--c)/30' : 'border-line',
      )}
    >
      <span className={cn('flex max-w-full items-center gap-1.5 font-medium', big ? 'text-base' : 'text-sm')}>
        {color && <span className="size-2.5 shrink-0 rounded-full bg-(--c)" aria-hidden="true" />}
        {a.savings && <IconSavings />}
        <span className="truncate">{a.name}</span>
        {a.id === data.defaultAccountId && <IconStar />}
      </span>
      <strong
        className={cn(
          'max-w-full truncate font-semibold tracking-tight tabular-nums transition-colors',
          AMOUNT[v.size],
          b < 0 ? 'text-expense' : v.colorText && color ? 'text-(--c)' : a.savings && !color && 'text-saving',
        )}
      >
        {money(data, b, a.currency)}
      </strong>
      {a.currency !== view && <span className={cn('text-muted tabular-nums', big ? 'text-sm' : 'text-xs')}>{`≈ ${money(data, convert(data, b, a.currency, view), view)}`}</span>}
    </button>
  )
}
