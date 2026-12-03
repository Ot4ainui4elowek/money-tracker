import type { Kind } from '../store'
import type { PageProps } from './shared'
import { useMemo, useState } from 'react'
import { TxList } from '../components/TxList'
import { accountOf, categoryName, monthKey, sortTxs } from '../store'
import { Chip, Chips, inputCls, Segmented } from '../ui'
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
  // сумму ищем без пробелов и с любым разделителем: «1 250,5», «1250.5», «1250»
  const qNum = q.replace(/\s/g, '').replace('.', ',')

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
    if (`${t.kind === 'transfer' ? '' : categoryName(data, t.category)} ${names} ${t.note}`.toLowerCase().includes(q))
      return true
    const amounts = [t.amount, t.kind === 'transfer' ? t.toAmount : undefined].filter(a => a !== undefined).map(a => String(a).replace('.', ','))
    return /\d/.test(qNum) && amounts.some(a => a.includes(qNum))
  })), [data, month, filter, acc, q, qNum])

  return (
    <>
      {!q && <MonthSwitch month={month} setMonth={setMonth} />}
      <input className={inputCls} type="search" placeholder="Поиск по всем месяцам" value={query} onChange={e => setQuery(e.target.value)} aria-label="Поиск операций" />
      <div className="flex flex-col gap-2">
        <Segmented<Kind | 'all'> label="Тип операций" size="sm" value={filter} onChange={setFilter} options={FILTERS.map(f => ({ value: f.id, label: f.label }))} />
        {data.accounts.length > 1 && (
          <Chips role="radiogroup" aria-label="Счёт">
            <Chip role="radio" aria-checked={!acc} onClick={() => setAcc('')}>Все счета</Chip>
            {data.accounts.map(a => <Chip key={a.id} role="radio" aria-checked={acc === a.id} onClick={() => setAcc(a.id)}>{a.name}</Chip>)}
          </Chips>
        )}
      </div>
      <TxList key={`${month}|${filter}|${acc}|${q}`} txs={txs} data={data} view={view} onOpen={openTx} empty={q ? 'Ничего не нашлось' : 'В этом месяце операций нет'} />
    </>
  )
}
