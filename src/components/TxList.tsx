import type { Data, Tx } from '../store'
import { categoryBadge, categoryColor, dayTitle, money } from '../format'
import { accountOf, categoryName, todayISO, txIn } from '../store'

export function TxList({ txs, data, view, onOpen, empty }: { txs: Tx[], data: Data, view: string, onOpen: (t: Tx) => void, empty?: string }) {
  if (!txs.length)
    return <p className="empty">{empty ?? 'Операций пока нет'}</p>

  const today = todayISO()
  const groups: { date: string, items: Tx[] }[] = []
  for (const t of txs) {
    const last = groups.at(-1)
    if (last?.date === t.date)
      last.items.push(t)
    else groups.push({ date: t.date, items: [t] })
  }
  // Итог дня: доходы − расходы в валюте показа (переводы не меняют общую сумму)
  const dayNet = (items: Tx[]) => items.reduce((s, t) => t.kind === 'transfer' ? s : s + (t.kind === 'income' ? 1 : -1) * txIn(data, t, view), 0)

  return (
    <div className="tx-groups">
      {groups.map(g => (
        <section key={g.date} className="tx-group">
          <h3 className="tx-day">
            <span>{dayTitle(g.date, today)}</span>
            <span className="muted">{money(data, dayNet(g.items), view, true)}</span>
          </h3>
          <ul className="card tx-list">
            {g.items.map((t) => {
              const from = accountOf(data, t.accountId)
              const to = accountOf(data, t.toAccountId)
              const cur = from?.currency ?? view
              const isTransfer = t.kind === 'transfer'
              const cat = isTransfer ? '' : categoryName(data, t.category)
              return (
                <li key={t.id}>
                  <button type="button" className="tx" onClick={() => onOpen(t)}>
                    <span className={`tx-dot kind-${t.kind}`} style={t.kind === 'expense' ? { background: categoryColor(data, t.category) } : undefined} aria-hidden="true">
                      {isTransfer ? '⇄' : categoryBadge(cat)}
                    </span>
                    <span className="tx-main">
                      <span className="tx-title">{isTransfer ? `${from?.name} → ${to?.name}` : cat}</span>
                      <span className="tx-note">
                        {isTransfer ? t.note : [from?.name, t.note].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="tx-amounts">
                      <span className={`tx-amount amount-${t.kind}`}>
                        {money(data, t.kind === 'income' ? t.amount : -t.amount, cur, true)}
                      </span>
                      {isTransfer && to && to.currency !== cur && (
                        <span className="tx-sub amount-income">{money(data, t.toAmount ?? 0, to.currency, true)}</span>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
