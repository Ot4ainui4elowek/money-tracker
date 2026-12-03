import type { Kind } from '../store'
import type { PageProps } from './shared'
import { useMemo, useState } from 'react'
import { TxList } from '../components/TxList'
import { accountOf, categoryName, monthKey, sortTxs } from '../store'
import { Chip, Chips, inputCls } from '../ui'
import { MonthSwitch } from './shared'

const FILTERS: { id: Kind | 'all', label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'expense', label: 'Расходы' },
  { id: 'income', label: 'Доходы' },
  { id: 'transfer', label: 'Переводы' },
]

export default function HistoryPage({ store, month, setMonth, view, openTx }: PageProps) {
  const { data } = store
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const [acc, setAcc] = useState('')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  const txs = useMemo(() => sortTxs(data.txs.filter((t) => {
    if (!q && monthKey(t.date) !== month)
      return false
    if (filter !== 'all' && t.kind !== filter)
      return false
    if (acc && t.accountId !== acc && t.toAccountId !== acc)
      return false
    if (!q)
      return true
    const names = `${accountOf(data, t.accountId)?.name ?? ''} ${accountOf(data, t.toAccountId)?.name ?? ''}`
    return `${t.kind === 'transfer' ? '' : categoryName(data, t.category)} ${names} ${t.note} ${t.amount}`.toLowerCase().includes(q)
  })), [data, month, filter, acc, q])

  return (
    <>
      {!q && <MonthSwitch month={month} setMonth={setMonth} />}
      <input className={inputCls} type="search" placeholder="Поиск по всем месяцам" value={query} onChange={e => setQuery(e.target.value)} aria-label="Поиск операций" />
      <div className="flex flex-col gap-2">
        <Chips scroll role="radiogroup" aria-label="Тип операций">
          {FILTERS.map(f => <Chip key={f.id} role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</Chip>)}
        </Chips>
        {data.accounts.length > 1 && (
          <Chips scroll role="radiogroup" aria-label="Счёт">
            <Chip role="radio" aria-checked={!acc} onClick={() => setAcc('')}>Все счета</Chip>
            {data.accounts.map(a => <Chip key={a.id} role="radio" aria-checked={acc === a.id} onClick={() => setAcc(a.id)}>{a.name}</Chip>)}
          </Chips>
        )}
      </div>
      <TxList key={`${month}|${filter}|${acc}|${q}`} txs={txs} data={data} view={view} onOpen={openTx} empty={q ? 'Ничего не нашлось' : 'В этом месяце операций нет'} />
    </>
  )
}
