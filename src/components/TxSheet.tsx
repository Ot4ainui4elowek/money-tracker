import type { FormEvent } from 'react'
import type { Kind, Store, Tx } from '../store'
import { useState } from 'react'
import { money, parseAmount } from '../format'
import { jarBalance, todayISO, uid } from '../store'
import { Sheet } from './Sheet'

export const KIND_LABEL: Record<Kind, string> = { expense: 'Расход', income: 'Доход', saving: 'Отложить' }

interface Props {
  store: Store
  /** Редактируем существующую операцию */
  tx?: Tx
  /** Или создаём новую с этим видом / копилкой */
  kind?: Kind
  jarId?: string
  withdraw?: boolean
  onClose: () => void
}

export function TxSheet({ store, tx, kind: kind0, jarId, withdraw, onClose }: Props) {
  const { data } = store
  const [kind, setKind] = useState<Kind>(tx?.kind ?? kind0 ?? 'expense')
  const [out, setOut] = useState(tx ? tx.kind === 'saving' && tx.amount < 0 : !!withdraw)
  const [amount, setAmount] = useState(tx ? String(Math.abs(tx.amount)).replace('.', ',') : '')
  const [category, setCategory] = useState(tx?.category ?? (kind0 === 'saving' ? jarId ?? data.jars[0]?.id ?? '' : ''))
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [note, setNote] = useState(tx?.note ?? '')
  const [newJar, setNewJar] = useState('')
  const [error, setError] = useState('')

  const options = kind === 'saving'
    ? data.jars.map(j => ({ id: j.id, label: j.name }))
    : data.categories[kind].map(c => ({ id: c, label: c }))

  const switchKind = (k: Kind) => {
    setKind(k)
    setError('')
    setCategory(k === 'saving' ? data.jars[0]?.id ?? '' : '')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const value = parseAmount(amount)
    if (!(value > 0))
      return setError('Введите сумму больше нуля')
    let cat = category
    if (kind === 'saving' && !data.jars.length) {
      const name = newJar.trim() || 'Копилка'
      const jar = { id: uid(), name, target: 0 }
      store.saveJar(jar)
      cat = jar.id
    }
    if (!cat)
      return setError(kind === 'saving' ? 'Выберите копилку' : 'Выберите категорию')
    if (kind === 'saving' && out) {
      const has = jarBalance(data.txs.filter(t => t.id !== tx?.id), cat)
      if (value > has)
        return setError(`В копилке только ${money(has, data.currency)}`)
    }
    store.saveTx({
      id: tx?.id ?? uid(),
      kind,
      amount: kind === 'saving' && out ? -value : value,
      category: cat,
      date: date || todayISO(),
      note: note.trim(),
      createdAt: tx?.createdAt ?? Date.now(),
    })
    navigator.vibrate?.(10)
    onClose()
  }

  return (
    <Sheet title={tx ? 'Изменить операцию' : 'Новая операция'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="segmented" role="radiogroup" aria-label="Тип операции">
          {(['expense', 'income', 'saving'] as Kind[]).map(k => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={`seg seg-${k}`} onClick={() => switchKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>

        {kind === 'saving' && (
          <div className="segmented small" role="radiogroup" aria-label="Направление">
            <button type="button" role="radio" aria-checked={!out} className="seg" onClick={() => setOut(false)}>В копилку</button>
            <button type="button" role="radio" aria-checked={out} className="seg" onClick={() => setOut(true)}>Из копилки</button>
          </div>
        )}

        <label className="amount-field">
          <span className="sr-only">Сумма</span>
          <input
            autoFocus
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="0"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))
              setError('')
            }}
            aria-invalid={!!error}
          />
          <span className="amount-cur">{money(0, data.currency).replace(/[\d\s,.]/g, '')}</span>
        </label>

        <fieldset className="field">
          <legend>{kind === 'saving' ? 'Копилка' : 'Категория'}</legend>
          {kind === 'saving' && !data.jars.length
            ? <input className="input" placeholder="Название копилки, например «Отпуск»" value={newJar} onChange={e => setNewJar(e.target.value)} />
            : (
                <div className="chips">
                  {options.map(o => (
                    <button
                      key={o.id}
                      type="button"
                      className="chip"
                      aria-pressed={category === o.id}
                      onClick={() => {
                        setCategory(o.id)
                        setError('')
                      }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
        </fieldset>

        <div className="row2">
          <label className="field">
            <span className="label">Дата</span>
            <input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </label>
          <label className="field">
            <span className="label">Комментарий</span>
            <input className="input" placeholder="Необязательно" value={note} onChange={e => setNote(e.target.value)} maxLength={120} />
          </label>
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        <div className="form-actions">
          {tx && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirm('Удалить операцию?')) {
                  store.deleteTx(tx.id)
                  onClose()
                }
              }}
            >
              Удалить
            </button>
          )}
          <button type="submit" className={`btn btn-primary btn-${kind}`}>{tx ? 'Сохранить' : 'Добавить'}</button>
        </div>
      </form>
    </Sheet>
  )
}
