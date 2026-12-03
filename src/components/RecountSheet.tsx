import type { Store } from '../store'
import { useState } from 'react'
import { money, parseAmount, symbolOf } from '../format'
import { balance, convert, todayISO } from '../store'
import { Actions, Button, Check, cn, Field, inputCls, Muted, Suffix } from '../ui'
import { IconSavings } from './Icons'
import { Sheet } from './Sheet'

const clean = (s: string) => s.replace(/[^\d.,\s−-]/g, '')
const parseSigned = (s: string) => {
  const t = s.trim()
  if (!t)
    return undefined
  const n = parseAmount(t.replace(/^[−-]/, ''))
  return /^[−-]/.test(t) ? -n : n
}

/**
 * Пересчёт денег: пользователь вводит, сколько реально на каждом счёте.
 * Всё, что не сходится, записывается расходом (стало меньше) или доходом (стало больше).
 */
export function RecountSheet({ store, view, onClose }: { store: Store, view: string, onClose: () => void }) {
  const { data } = store
  const [values, setValues] = useState<Record<string, string>>({})
  const [date, setDate] = useState(todayISO())
  // По умолчанию пересчёт «серый»: остаток исправляется, статистика не искажается
  const [counted, setCounted] = useState(false)

  const rows = data.accounts.map((a) => {
    const now = balance(data, a.id)
    const fact = parseSigned(values[a.id] ?? '')
    const diff = fact === undefined || !Number.isFinite(fact) ? 0 : Math.round((fact - now) * 100) / 100
    return { a, now, fact, diff }
  })
  const changed = rows.filter(r => r.diff)
  const lost = changed.reduce((s, r) => r.diff < 0 ? s + convert(data, -r.diff, r.a.currency, view) : s, 0)
  const found = changed.reduce((s, r) => r.diff > 0 ? s + convert(data, r.diff, r.a.currency, view) : s, 0)

  return (
    <Sheet title="Пересчитать деньги" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!changed.length)
            return
          store.recount(Object.fromEntries(changed.map(r => [r.a.id, r.fact!])), date || todayISO(), counted)
          navigator.vibrate?.(10)
          onClose()
        }}
      >
        <Muted>Впишите, сколько денег на самом деле. Разница запишется в категорию «Пересчёт»: недостача — расходом, излишек — доходом. Пустые счета не меняются.</Muted>

        <ul className="flex flex-col gap-3">
          {rows.map(({ a, now, diff }) => (
            <li key={a.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  {a.savings && <IconSavings />}
                  <span className="truncate">{a.name}</span>
                </span>
                <span className="shrink-0 text-muted tabular-nums">
                  в приложении
                  {' '}
                  {money(data, now, a.currency)}
                </span>
              </div>
              <Suffix suffix={symbolOf(data, a.currency)}>
                <input
                  className={cn(inputCls, 'pr-16 tabular-nums')}
                  inputMode="decimal"
                  placeholder={String(Math.round(now * 100) / 100).replace('.', ',')}
                  aria-label={`Сколько на самом деле: ${a.name}`}
                  value={values[a.id] ?? ''}
                  onChange={e => setValues(v => ({ ...v, [a.id]: clean(e.target.value) }))}
                />
              </Suffix>
              {diff !== 0 && (
                <p className={cn('animate-fade text-sm font-medium tabular-nums', diff < 0 ? 'text-expense' : 'text-income')}>
                  {money(data, diff, a.currency, true)}
                  {' '}
                  {diff < 0 ? '→ расход' : '→ доход'}
                </p>
              )}
            </li>
          ))}
        </ul>

        <Field label="Дата пересчёта">
          <input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} required />
        </Field>

        <div className="flex flex-col gap-1">
          <Check checked={counted} onChange={setCounted}>Учитывать в статистике</Check>
          <Muted>
            {counted
              ? 'Разница войдёт в доходы, расходы и графики.'
              : 'Серая запись: остатки счетов исправятся, но в доходы, расходы и графики разница не попадёт.'}
          </Muted>
        </div>

        {changed.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md bg-expense/10 px-3 py-2.5 text-expense">
              <p className="text-xs">Ушло непонятно куда</p>
              <p className="font-semibold tabular-nums">{money(data, lost, view)}</p>
            </div>
            <div className="rounded-md bg-income/10 px-3 py-2.5 text-income">
              <p className="text-xs">Нашлось лишнего</p>
              <p className="font-semibold tabular-nums">{money(data, found, view)}</p>
            </div>
          </div>
        )}

        <Actions>
          <Button type="submit" variant="primary" disabled={!changed.length}>
            {changed.length ? `Пересчитать (${changed.length})` : 'Всё сходится'}
          </Button>
        </Actions>
      </form>
    </Sheet>
  )
}
