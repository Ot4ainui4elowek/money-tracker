import type { FormEvent } from 'react'
import type { Data, Kind, Store, Tx } from '../store'
import { useState } from 'react'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { accountOf, balance, convert, todayISO, uid } from '../store'
import { CategoryIcon } from './CategoryIcon'
import { CategorySheet } from './Categories'
import { IconPlus, IconSavings } from './Icons'
import { Sheet } from './Sheet'

export const KIND_LABEL: Record<Kind, string> = { expense: 'Расход', income: 'Доход', transfer: 'Перевод' }

export interface TxPreset {
  kind?: Kind
  accountId?: string
  toAccountId?: string
}

interface Props extends TxPreset {
  store: Store
  tx?: Tx
  onClose: () => void
}

const toInput = (n: number) => (n ? String(Math.round(n * 100) / 100).replace('.', ',') : '')

function AccountChips({ data, value, onChange, exclude, label }: { data: Data, value: string, onChange: (id: string) => void, exclude?: string, label: string }) {
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="chips">
        {data.accounts.filter(a => a.id !== exclude).map(a => (
          <button key={a.id} type="button" className="chip" aria-pressed={value === a.id} onClick={() => onChange(a.id)}>
            {a.savings && <IconSavings />}
            {a.name}
            <span className="chip-sub">{money(data, balance(data, a.id), a.currency)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function TxSheet({ store, tx, kind: kind0, accountId: acc0, toAccountId: to0, onClose }: Props) {
  const { data } = store
  const firstRegular = data.accounts.find(a => !a.savings)?.id ?? data.accounts[0]?.id ?? ''
  const defaultAcc = accountOf(data, data.defaultAccountId) ? data.defaultAccountId : firstRegular

  const [kind, setKind] = useState<Kind>(tx?.kind ?? kind0 ?? 'expense')
  const [accountId, setAccountId] = useState(tx?.accountId ?? acc0 ?? defaultAcc)
  const [toAccountId, setToAccountId] = useState(tx?.toAccountId ?? to0 ?? data.accounts.find(a => a.id !== (acc0 ?? defaultAcc))?.id ?? '')
  const [amount, setAmount] = useState(tx ? toInput(tx.amount) : '')
  // Сумма зачисления при переводе между валютами: null — считаем по курсу, иначе введена вручную
  const [toAmount, setToAmount] = useState<string | null>(tx?.kind === 'transfer' && tx.toAmount !== tx.amount ? toInput(tx.toAmount ?? 0) : null)
  const [category, setCategory] = useState(tx?.category ?? '')
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [note, setNote] = useState(tx?.note ?? '')
  const [error, setError] = useState('')
  const [newCat, setNewCat] = useState(false)
  const [newCatId, setNewCatId] = useState(uid)

  const from = accountOf(data, accountId)
  const to = accountOf(data, toAccountId)
  const value = parseAmount(amount)
  const cross = kind === 'transfer' && from && to && from.currency !== to.currency
  const autoTo = from && to && value > 0 ? convert(data, value, from.currency, to.currency) : 0
  const toValue = cross ? (toAmount === null ? autoTo : parseAmount(toAmount)) : value

  if (!data.accounts.length) {
    return (
      <Sheet title="Новая операция" onClose={onClose}>
        <p className="empty">Сначала добавьте счёт в разделе «Счета».</p>
        <a className="btn btn-primary wide" href="#/accounts" onClick={onClose}>К счетам</a>
      </Sheet>
    )
  }

  const left = from && value > 0 && kind !== 'income' ? balance(data, from.id, tx?.id) - value : null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!(value > 0))
      return setError('Введите сумму больше нуля')
    if (!from)
      return setError('Выберите счёт')
    if (kind === 'transfer') {
      if (!to)
        return setError('Выберите, куда перевести')
      if (!(toValue > 0))
        return setError('Введите, сколько пришло на счёт')
    }
    else if (!category) {
      return setError('Выберите категорию')
    }
    store.saveTx({
      id: tx?.id ?? uid(),
      kind,
      accountId: from.id,
      amount: value,
      ...(kind === 'transfer' ? { toAccountId: to!.id, toAmount: Math.round(toValue * 100) / 100 } : {}),
      category: kind === 'transfer' ? '' : category,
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
          {(['expense', 'income', 'transfer'] as Kind[]).map(k => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className={`seg seg-${k}`}
              onClick={() => {
                setKind(k)
                setError('')
                setCategory('')
                if (k === 'transfer' && toAccountId === accountId)
                  setToAccountId(data.accounts.find(a => a.id !== accountId)?.id ?? '')
              }}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>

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
          <span className="amount-cur">{from ? symbolOf(data, from.currency) : ''}</span>
        </label>

        <AccountChips
          data={data}
          value={accountId}
          label={kind === 'income' ? 'На счёт' : kind === 'transfer' ? 'Откуда' : 'Со счёта'}
          onChange={(id) => {
            setAccountId(id)
            setToAmount(null)
            if (id === toAccountId)
              setToAccountId(data.accounts.find(a => a.id !== id)?.id ?? '')
          }}
        />
        {left !== null && left < 0 && <p className="hint">На счёте станет {money(data, left, from!.currency)}</p>}

        {kind === 'transfer'
          ? (
              <>
                <AccountChips
                  data={data}
                  value={toAccountId}
                  exclude={accountId}
                  label="Куда"
                  onChange={(id) => {
                    setToAccountId(id)
                    setToAmount(null)
                  }}
                />
                {cross && (
                  <div className="exchange">
                    <label className="field">
                      <span className="label">Придёт на «{to!.name}»</span>
                      <span className="input-suffix">
                        <input
                          className="input"
                          inputMode="decimal"
                          value={toAmount ?? toInput(autoTo)}
                          placeholder="0"
                          onChange={e => setToAmount(e.target.value.replace(/[^\d.,\s]/g, ''))}
                        />
                        <span>{symbolOf(data, to!.currency)}</span>
                      </span>
                    </label>
                    <p className="muted small">
                      {value > 0 && toValue > 0
                        ? `Курс обмена: 1 ${symbolOf(data, from!.currency)} = ${formatRate(toValue / value)} ${symbolOf(data, to!.currency)}`
                        : `По вашему курсу: 1 ${symbolOf(data, from!.currency)} = ${formatRate(convert(data, 1, from!.currency, to!.currency))} ${symbolOf(data, to!.currency)}`}
                      {toAmount !== null && (
                        <>
                          {' · '}
                          <button type="button" className="link-btn" onClick={() => setToAmount(null)}>по курсу</button>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </>
            )
          : (
              <fieldset className="field">
                <legend>Категория</legend>
                <div className="chips">
                  {data.categories.filter(c => c.kind === kind).map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className="chip"
                      aria-pressed={category === c.id}
                      onClick={() => {
                        setCategory(c.id)
                        setError('')
                      }}
                    >
                      <CategoryIcon data={data} id={c.id} size="sm" />
                      {c.name}
                    </button>
                  ))}
                  <button type="button" className="chip chip-add" onClick={() => setNewCat(true)}>
                    <IconPlus />
                    Новая
                  </button>
                </div>
              </fieldset>
            )}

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
      {newCat && kind !== 'transfer' && (
        <CategorySheet
          store={store}
          cat={{ id: newCatId, name: '', kind, icon: 'tag' }}
          onClose={() => setNewCat(false)}
          onSaved={(id) => {
            setCategory(id)
            setError('')
            setNewCatId(uid())
          }}
        />
      )}
    </Sheet>
  )
}
