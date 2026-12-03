import type { Data, Tx } from '../store'
import { colorFor, dayTitle, money } from '../format'
import { todayISO } from '../store'

function txTitle(t: Tx, data: Data): string {
  if (t.kind === 'saving') {
    const jar = data.jars.find(j => j.id === t.category)
    return `${t.amount >= 0 ? 'В копилку' : 'Из копилки'} «${jar?.name ?? 'удалена'}»`
  }
  return t.category
}

function signed(t: Tx): number {
  // Как операция меняет свободные деньги
  if (t.kind === 'income')
    return t.amount
  return -t.amount
}

export function TxList({ txs, data, onOpen, empty }: { txs: Tx[], data: Data, onOpen: (t: Tx) => void, empty?: string }) {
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

  return (
    <div className="tx-groups">
      {groups.map(g => (
        <section key={g.date} className="tx-group">
          <h3 className="tx-day">
            <span>{dayTitle(g.date, today)}</span>
            <span className="muted">{money(g.items.reduce((s, t) => s + signed(t), 0), data.currency, true)}</span>
          </h3>
          <ul className="card tx-list">
            {g.items.map(t => (
              <li key={t.id}>
                <button type="button" className="tx" onClick={() => onOpen(t)}>
                  <span className={`tx-dot kind-${t.kind}`} style={t.kind === 'expense' ? { background: colorFor(t.category) } : undefined} aria-hidden="true">
                    {(t.kind === 'saving' ? '◎' : t.category.charAt(0)).toUpperCase()}
                  </span>
                  <span className="tx-main">
                    <span className="tx-title">{txTitle(t, data)}</span>
                    {t.note && <span className="tx-note">{t.note}</span>}
                  </span>
                  <span className={`tx-amount amount-${t.kind}`}>{money(signed(t), data.currency, true)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
