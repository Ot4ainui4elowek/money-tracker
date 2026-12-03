import type { Data, Tx } from '../store'
import { memo, useState } from 'react'
import { dayTitle, money } from '../format'
import { accountOf, categoryName, inStats, todayISO, txIn } from '../store'
import { Button, cn, Empty } from '../ui'
import { CategoryIcon } from './CategoryIcon'

const PAGE = 100

const amountTone = { income: 'text-income', expense: 'text-fg', transfer: 'text-fg' } as const

const Row = memo(({ t, data, onOpen }: { t: Tx, data: Data, onOpen: (t: Tx) => void }) => {
  const from = accountOf(data, t.accountId)
  const to = accountOf(data, t.toAccountId)
  const cur = from?.currency ?? data.mainCurrency
  const isTransfer = t.kind === 'transfer'
  const title = isTransfer ? `${from?.name ?? '?'} → ${to?.name ?? '?'}` : categoryName(data, t.category)
  const sub = [isTransfer ? '' : from?.name, t.note, t.excluded && 'не в статистике'].filter(Boolean).join(' · ')
  return (
    <li className="border-line not-first:border-t">
      <button type="button" onClick={() => onOpen(t)} className={cn('flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-surface-2', t.excluded && 'opacity-50')}>
        <CategoryIcon data={data} id={t.category} transfer={isTransfer} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{title}</span>
          {sub && <span className="truncate text-sm text-muted">{sub}</span>}
        </span>
        <span className="flex flex-col items-end">
          <span className={cn('font-semibold whitespace-nowrap tabular-nums', t.excluded ? 'text-muted' : amountTone[t.kind])}>
            {money(data, t.kind === 'income' ? t.amount : -t.amount, cur, true)}
          </span>
          {isTransfer && to && to.currency !== cur && (
            <span className="text-sm whitespace-nowrap text-income tabular-nums">{money(data, t.toAmount ?? 0, to.currency, true)}</span>
          )}
        </span>
      </button>
    </li>
  )
})

/** Операции по дням. Длинный список показывается частями по 100. */
export const TxList = memo(({ txs, data, view, onOpen, empty }: { txs: Tx[], data: Data, view: string, onOpen: (t: Tx) => void, empty?: string }) => {
  const [limit, setLimit] = useState(PAGE)
  if (!txs.length)
    return <Empty>{empty ?? 'Операций пока нет'}</Empty>

  const today = todayISO()
  const groups: { date: string, items: Tx[] }[] = []
  for (const t of txs.slice(0, limit)) {
    const last = groups.at(-1)
    if (last?.date === t.date)
      last.items.push(t)
    else groups.push({ date: t.date, items: [t] })
  }
  // Итог дня: доходы − расходы в валюте показа (переводы не меняют общую сумму)
  const dayNet = (items: Tx[]) => items.reduce((s, t) => t.kind === 'transfer' || !inStats(t) ? s : s + (t.kind === 'income' ? 1 : -1) * txIn(data, t, view), 0)

  return (
    <div className="flex flex-col gap-4">
      {groups.map(g => (
        <section key={g.date}>
          <h3 className="mx-1 mb-2 flex justify-between text-sm font-semibold">
            <span>{dayTitle(g.date, today)}</span>
            <span className="font-normal text-muted tabular-nums">{money(data, dayNet(g.items), view, true)}</span>
          </h3>
          <ul className="overflow-hidden rounded-lg border border-line bg-surface">
            {g.items.map(t => <Row key={t.id} t={t} data={data} onOpen={onOpen} />)}
          </ul>
        </section>
      ))}
      {txs.length > limit && (
        <Button onClick={() => setLimit(l => l + PAGE)}>
          Показать ещё (
          {txs.length - limit}
          )
        </Button>
      )}
    </div>
  )
})
