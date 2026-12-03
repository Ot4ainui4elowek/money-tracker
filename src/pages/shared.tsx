import type { TxPreset } from '../components/TxSheet'
import type { Data, Store, Tx } from '../store'
import { IconChevronLeft, IconChevronRight } from '../components/Icons'
import { monthTitle, symbolOf } from '../format'
import { monthKey, shiftMonth, todayISO } from '../store'
import { IconButton } from '../ui'

export interface PageProps {
  store: Store
  month: string
  setMonth: (m: string) => void
  /** Валюта, в которой показываем итоги */
  view: string
  setView: (code: string) => void
  openTx: (t: Tx) => void
  newTx: (preset: TxPreset) => void
  /** Вложенная страница раздела (#/settings/<sub>) */
  sub: string
}

export function MonthSwitch({ month, setMonth }: { month: string, setMonth: (m: string) => void }) {
  const current = monthKey(todayISO())
  return (
    <div className="flex items-center justify-between gap-2">
      <IconButton onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Предыдущий месяц"><IconChevronLeft /></IconButton>
      <button type="button" className="h-11 rounded-md px-3 text-lg font-semibold" onClick={() => setMonth(current)} aria-label="Вернуться к текущему месяцу" disabled={month === current}>
        {monthTitle(month)}
      </button>
      <IconButton onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Следующий месяц"><IconChevronRight /></IconButton>
    </div>
  )
}

/** Переключатель валюты показа: основная + валюты счетов. */
export function ViewSwitch({ data, view, setView }: { data: Data, view: string, setView: (c: string) => void }) {
  const list = [...new Set([data.mainCurrency, ...data.accounts.map(a => a.currency)])]
  if (list.length < 2)
    return null
  return (
    <div role="radiogroup" aria-label="Показывать суммы в валюте" className="inline-flex gap-0.5 rounded-full bg-surface-2 p-1">
      {list.map(c => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={view === c}
          onClick={() => setView(c)}
          title={c}
          className="h-8 min-w-10 rounded-full px-2.5 text-sm font-semibold text-muted transition-colors aria-checked:bg-surface aria-checked:text-fg"
        >
          {symbolOf(data, c)}
        </button>
      ))}
    </div>
  )
}

/** Итог: всего / свободные / отложено. */
export function Totals({ data, view, setView, total, free, stash, note }: { data: Data, view: string, setView: (c: string) => void, total: string, free: string, stash: string, note?: boolean }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">Всего денег</p>
        <ViewSwitch data={data} view={view} setView={setView} />
      </div>
      <p className="text-3xl font-semibold tracking-tight tabular-nums" aria-live="polite">{total}</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-muted">Свободные</p>
          <p className="font-semibold tabular-nums">{free}</p>
        </div>
        <a href="#/accounts" className="rounded-md bg-saving/10 px-3 py-2.5 text-saving">
          <p className="text-xs">Отложено</p>
          <p className="font-semibold tabular-nums">{stash}</p>
        </a>
      </div>
      {note && <p className="text-xs text-muted">Пересчёт по вашим курсам</p>}
    </section>
  )
}
