import type { Store } from '../store'
import { useState } from 'react'
import { money, parseAmount, symbolOf } from '../format'
import { accountOf, balance, splitSavings, withSavings } from '../store'
import { Actions, Button, cn, ErrorText, Field, inputCls, Muted, Suffix, Switch } from '../ui'
import { Sheet } from './Sheet'

/** Часть денег счёта — в новую копилку. Это не перевод: в «Отложено» за месяц не попадает. */
function SplitForm({ store, onDone }: { store: Store, onDone: () => void }) {
  const { data } = store
  // сначала — счёт, который сейчас служит и счётом, и копилкой
  const list = data.accounts.filter(a => balance(data, a.id) > 0).sort((a, b) => Number(b.savings) - Number(a.savings) || balance(data, b.id) - balance(data, a.id))
  const [from, setFrom] = useState(list[0]?.id ?? '')
  const [name, setName] = useState('Копилка')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const acc = accountOf(data, from)
  if (!acc)
    return <Muted>Нет счетов с деньгами, отделять пока нечего.</Muted>
  const have = balance(data, acc.id)
  const value = amount.trim() ? parseAmount(amount) : 0
  const ok = value > 0 && value <= have

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const n = name.trim()
        if (!n)
          return setError('Введите название копилки')
        if (data.accounts.some(a => a.name.toLowerCase() === n.toLowerCase() && a.currency === acc.currency))
          return setError('Счёт с таким названием в этой валюте уже есть')
        if (!(value > 0))
          return setError('Введите, сколько из этих денег отложено')
        if (value > have)
          return setError(`На счёте только ${money(data, have, acc.currency)}`)
        store.update(d => splitSavings(d, acc.id, n, value))
        onDone()
      }}
    >
      <Field label="Из какого счёта">
        <select
          className={inputCls}
          value={from}
          onChange={(e) => {
            setFrom(e.target.value)
            setError('')
          }}
        >
          {list.map(a => <option key={a.id} value={a.id}>{`${a.name} · ${money(data, balance(data, a.id), a.currency)}`}</option>)}
        </select>
      </Field>
      <Field label="Название копилки">
        <input className={inputCls} maxLength={40} value={name} onChange={e => setName(e.target.value)} />
      </Field>
      <Field label="Сколько из этих денег отложено" hint={ok ? `Останется на «${acc.name}»: ${money(data, have - value, acc.currency)}` : undefined}>
        <Suffix suffix={symbolOf(data, acc.currency)}>
          <input
            className={cn(inputCls, 'pr-14')}
            inputMode="decimal"
            value={amount}
            placeholder="0"
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.,\s]/g, ''))
              setError('')
            }}
          />
        </Suffix>
      </Field>
      <Muted>{`«${acc.name}» станет обычным счётом. В доходы, расходы и «Отложено» за месяц эта сумма не попадёт.`}</Muted>
      {error && <ErrorText>{error}</ErrorText>}
      <Actions>
        <Button onClick={onDone}>Отмена</Button>
        <Button type="submit" variant="primary">Отделить</Button>
      </Actions>
    </form>
  )
}

/** Куда откладываю: какие счета — копилки. Только переводы в них считаются отложенным. */
export function SavingsSheet({ store, onClose }: { store: Store, onClose: () => void }) {
  const { data } = store
  const [split, setSplit] = useState(false)
  return (
    <Sheet title={split ? 'Отделить копилку' : 'Куда откладываю'} onClose={onClose}>
      {split
        ? <SplitForm store={store} onDone={() => setSplit(false)} />
        : (
            <div className="flex flex-col gap-5">
              <Muted>«Отложено» считает только переводы на отмеченные счета и обратно. Остальные счета обычные, их деньги входят в «свободные».</Muted>
              <ul className="flex flex-col">
                {data.accounts.map(a => (
                  <li key={a.id} className="border-line py-1.5 not-first:border-t">
                    <Switch checked={a.savings} onChange={on => store.update(d => withSavings(d, a.id, on))} hint={money(data, balance(data, a.id), a.currency)}>
                      {a.name}
                    </Switch>
                  </li>
                ))}
              </ul>
              <Muted>Если поменять выбор, «Отложено» пересчитается и за прошлые месяцы. Доходы, расходы и проценты плана не изменятся.</Muted>
              <div className="flex flex-col gap-2 border-t border-line pt-5">
                <Button onClick={() => setSplit(true)}>Отделить копилку от счёта</Button>
                <span className="text-xs text-muted">Если на одном счёте лежат и отложенные деньги, и те, что тратите.</span>
              </div>
            </div>
          )}
    </Sheet>
  )
}
