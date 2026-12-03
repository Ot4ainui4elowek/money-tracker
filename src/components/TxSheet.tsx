import type { FormEvent, ReactNode } from 'react'
import type { Data, Kind, Store, Tx } from '../store'
import { useState } from 'react'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { accountOf, balance, convert, isRecount, todayISO, uid } from '../store'
import { Actions, Button, Check, Chip, Chips, ErrorText, Field, inputCls, LinkButton, Muted, Segmented, Suffix } from '../ui'
import { CategorySheet } from './Categories'
import { CategoryIcon } from './CategoryIcon'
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
const onlyAmount = (s: string) => s.replace(/[^\d.,\s]/g, '')

function Group({ label, children }: { label: string, children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm text-muted">{label}</legend>
      {children}
    </fieldset>
  )
}

function AccountChips({ data, value, onChange, exclude, label }: { data: Data, value: string, onChange: (id: string) => void, exclude?: string, label: string }) {
  return (
    <Group label={label}>
      <Chips>
        {data.accounts.filter(a => a.id !== exclude).map(a => (
          <Chip key={a.id} aria-pressed={value === a.id} onClick={() => onChange(a.id)}>
            {a.savings && <IconSavings />}
            {a.name}
            <span className="text-xs opacity-60 tabular-nums">{money(data, balance(data, a.id), a.currency)}</span>
          </Chip>
        ))}
      </Chips>
    </Group>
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
  // Сумма зачисления при переводе между валютами: null — по курсу, иначе введена вручную
  const [toAmount, setToAmount] = useState<string | null>(tx?.kind === 'transfer' && tx.toAmount !== tx.amount ? toInput(tx.toAmount ?? 0) : null)
  const [category, setCategory] = useState(tx?.category ?? '')
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [note, setNote] = useState(tx?.note ?? '')
  const [error, setError] = useState('')
  const [excluded, setExcluded] = useState(tx?.excluded === true)
  // Тумблер статистики — у записей пересчёта (и у уже «серых» записей)
  const canExclude = !!tx && (isRecount(tx) || tx.excluded === true) && kind !== 'transfer'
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
        <p className="mb-4 text-muted">Сначала добавьте счёт в разделе «Счета».</p>
        <a className="inline-flex h-12 w-full items-center justify-center rounded-md bg-fg font-medium text-bg" href="#/accounts" onClick={onClose}>К счетам</a>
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
      ...(canExclude && excluded ? { excluded: true } : {}),
    })
    navigator.vibrate?.(10)
    onClose()
  }

  return (
    <Sheet title={tx ? 'Изменить операцию' : 'Новая операция'} onClose={onClose}>
      <form className="flex flex-col gap-5" onSubmit={submit}>
        <Segmented<Kind>
          label="Тип операции"
          value={kind}
          onChange={(k) => {
            setKind(k)
            setError('')
            setCategory('')
            if (k === 'transfer' && toAccountId === accountId)
              setToAccountId(data.accounts.find(a => a.id !== accountId)?.id ?? '')
          }}
          options={[
            { value: 'expense', label: 'Расход', tone: 'expense' },
            { value: 'income', label: 'Доход', tone: 'income' },
            { value: 'transfer', label: 'Перевод', tone: 'saving' },
          ]}
        />

        <label className="flex items-baseline justify-center gap-2 py-1">
          <span className="sr-only">Сумма</span>
          <input
            autoFocus
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="0"
            value={amount}
            aria-invalid={!!error}
            onChange={(e) => {
              setAmount(onlyAmount(e.target.value))
              setError('')
            }}
            className="w-full max-w-60 bg-transparent text-right text-3xl font-semibold tabular-nums placeholder:text-line focus:outline-none"
          />
          <span className="text-2xl font-medium text-muted">{from ? symbolOf(data, from.currency) : ''}</span>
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
        {left !== null && left < 0 && <p className="-mt-3 text-sm text-expense">На счёте станет {money(data, left, from!.currency)}</p>}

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
                  <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-3">
                    <Field label={`Придёт на «${to!.name}»`}>
                      <Suffix suffix={symbolOf(data, to!.currency)}>
                        <input
                          className={`${inputCls} pr-14`}
                          inputMode="decimal"
                          placeholder="0"
                          value={toAmount ?? toInput(autoTo)}
                          onChange={e => setToAmount(onlyAmount(e.target.value))}
                        />
                      </Suffix>
                    </Field>
                    <p className="text-sm text-muted">
                      {value > 0 && toValue > 0
                        ? `Курс обмена: 1 ${symbolOf(data, from!.currency)} = ${formatRate(toValue / value)} ${symbolOf(data, to!.currency)}`
                        : `По вашему курсу: 1 ${symbolOf(data, from!.currency)} = ${formatRate(convert(data, 1, from!.currency, to!.currency))} ${symbolOf(data, to!.currency)}`}
                      {toAmount !== null && (
                        <>
                          {' · '}
                          <LinkButton onClick={() => setToAmount(null)}>по курсу</LinkButton>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </>
            )
          : (
              <Group label="Категория">
                <Chips>
                  {data.categories.filter(c => c.kind === kind).map(c => (
                    <Chip
                      key={c.id}
                      aria-pressed={category === c.id}
                      onClick={() => {
                        setCategory(c.id)
                        setError('')
                      }}
                    >
                      <CategoryIcon data={data} id={c.id} size="sm" />
                      {c.name}
                    </Chip>
                  ))}
                  <Chip className="border-dashed text-muted" onClick={() => setNewCat(true)}>
                    <IconPlus />
                    Новая
                  </Chip>
                </Chips>
              </Group>
            )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Дата">
            <input className={inputCls} type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </Field>
          <Field label="Комментарий">
            <input className={inputCls} placeholder="Необязательно" value={note} onChange={e => setNote(e.target.value)} maxLength={120} />
          </Field>
        </div>

        {canExclude && (
          <div className="flex flex-col gap-1">
            <Check checked={!excluded} onChange={v => setExcluded(!v)}>Учитывать в статистике</Check>
            <Muted>{excluded ? 'Серая запись: меняет остаток счёта, но не входит в доходы, расходы и графики.' : 'Входит в доходы, расходы и графики.'}</Muted>
          </div>
        )}

        {error && <ErrorText>{error}</ErrorText>}

        <Actions>
          {tx && (
            <Button
              variant="danger"
              onClick={() => {
                if (confirm('Удалить операцию?')) {
                  store.deleteTx(tx.id)
                  onClose()
                }
              }}
            >
              Удалить
            </Button>
          )}
          <Button type="submit" variant={kind}>{tx ? 'Сохранить' : 'Добавить'}</Button>
        </Actions>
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
