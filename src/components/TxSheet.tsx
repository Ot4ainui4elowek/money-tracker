import type { FormEvent, ReactNode } from 'react'
import type { Data, Kind, Store, Tx } from '../store'
import { useMemo, useState } from 'react'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { accountOf, balance, convert, todayISO, uid } from '../store'
import { Actions, Button, Chip, Chips, cn, ErrorText, Field, inputCls, LinkButton, Segmented, Suffix, Switch } from '../ui'
import { CategorySheet } from './Categories'
import { CategoryIcon } from './CategoryIcon'
import { useConfirm } from './Confirm'
import { IconMore, IconPlus, IconSavings } from './Icons'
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

const LIMIT = 7

/** Категории плитками: частые сверху, остальные — по кнопке «Ещё». */
function CategoryGrid({ data, kind, usage, value, all, onAll, onNew, onChange }: {
  data: Data
  kind: 'expense' | 'income'
  usage: Map<string, number>
  value: string
  all: boolean
  onAll: () => void
  onNew: () => void
  onChange: (id: string) => void
}) {
  const list = data.categories.filter(c => c.kind === kind).sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
  const more = !all && list.length > LIMIT + 1
  let shown = more ? list.slice(0, LIMIT) : list
  // выбранная категория всегда на виду
  if (more && value && !shown.some(c => c.id === value)) {
    const sel = list.find(c => c.id === value)
    if (sel)
      shown = [...shown.slice(0, LIMIT - 1), sel]
  }
  const tile = 'flex min-w-0 animate-fade flex-col items-center gap-1 rounded-md px-1 py-2 text-xs transition active:scale-95 active:bg-surface-2'
  return (
    <div role="radiogroup" aria-label="Категория" className="grid grid-cols-4 gap-1">
      {shown.map(c => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)} className={cn(tile, 'aria-checked:bg-surface-2 aria-checked:font-medium *:first:transition-transform aria-checked:*:first:scale-110')}>
          <CategoryIcon data={data} id={c.id} />
          <span className="w-full truncate text-center">{c.name}</span>
        </button>
      ))}
      <button type="button" onClick={more ? onAll : onNew} className={cn(tile, 'text-muted')}>
        <span className="grid size-10 place-items-center rounded-md border border-dashed border-line">{more ? <IconMore /> : <IconPlus />}</span>
        <span>{more ? `Ещё ${list.length - shown.length}` : 'Новая'}</span>
      </button>
    </div>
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
  // Сколько на самом деле пришло при переводе между валютами: вводит пользователь, курс только подсказывает
  const [toAmount, setToAmount] = useState(tx?.kind === 'transfer' ? toInput(tx.toAmount ?? 0) : '')
  const [category, setCategory] = useState(tx?.category ?? '')
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [note, setNote] = useState(tx?.note ?? '')
  const [error, setError] = useState('')
  // «Серая» запись: меняет остаток, но не входит в статистику. Доступно для любого дохода и расхода
  const [excluded, setExcluded] = useState(tx?.excluded === true)
  const canExclude = kind !== 'transfer'
  const [allCats, setAllCats] = useState(false)
  // Категории — сначала самые частые
  const usage = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of data.txs) m.set(t.category, (m.get(t.category) ?? 0) + 1)
    return m
  }, [data.txs])
  const [newCat, setNewCat] = useState(false)
  const [newCatId, setNewCatId] = useState(uid)
  const [ask, confirmEl] = useConfirm()

  const from = accountOf(data, accountId)
  const to = accountOf(data, toAccountId)
  const value = parseAmount(amount)
  const cross = kind === 'transfer' && from && to && from.currency !== to.currency
  const autoTo = from && to && value > 0 ? convert(data, value, from.currency, to.currency, date) : 0
  const toValue = cross ? parseAmount(toAmount) : value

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
        return setError('Введите, сколько получили на счёт')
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

        <label className="flex min-w-0 cursor-text items-baseline gap-2 rounded-lg bg-surface-2 px-4 py-3">
          <span className="sr-only">Сумма</span>
          <input
            // при правке клавиатура не нужна сразу: чаще меняют категорию или дату
            autoFocus={!tx}
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="0"
            value={amount}
            aria-invalid={!!error}
            onChange={(e) => {
              setAmount(onlyAmount(e.target.value))
              setError('')
            }}
            size={Math.max(1, (amount || '0').length)}
            className="field-sizing-content max-w-full min-w-0 bg-transparent text-3xl font-semibold tracking-tight tabular-nums placeholder:text-muted focus:outline-none"
          />
          <span className="shrink-0 text-2xl font-medium text-muted">{from ? symbolOf(data, from.currency) : ''}</span>
        </label>

        <AccountChips
          data={data}
          value={accountId}
          label={kind === 'income' ? 'На счёт' : kind === 'transfer' ? 'Откуда' : 'Со счёта'}
          onChange={(id) => {
            setAccountId(id)
            setToAmount('')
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
                    setToAmount('')
                  }}
                />
                {cross && (
                  <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-3">
                    <Field label={`Сколько получили на «${to!.name}»`}>
                      <Suffix suffix={symbolOf(data, to!.currency)}>
                        <input
                          className={`${inputCls} pr-14`}
                          inputMode="decimal"
                          enterKeyHint="done"
                          placeholder={autoTo > 0 ? toInput(autoTo) : '0'}
                          value={toAmount}
                          aria-invalid={!!error && !(toValue > 0)}
                          onChange={(e) => {
                            setToAmount(onlyAmount(e.target.value))
                            setError('')
                          }}
                        />
                      </Suffix>
                    </Field>
                    <p className="text-sm text-muted">
                      {value > 0 && toValue > 0
                        ? `Курс обмена: 1 ${symbolOf(data, from!.currency)} = ${formatRate(toValue / value)} ${symbolOf(data, to!.currency)}`
                        : `По вашему курсу: 1 ${symbolOf(data, from!.currency)} = ${formatRate(convert(data, 1, from!.currency, to!.currency, date))} ${symbolOf(data, to!.currency)}`}
                      {!(toValue > 0) && autoTo > 0 && (
                        <>
                          {' · '}
                          <LinkButton onClick={() => setToAmount(toInput(autoTo))}>{`вставить ${toInput(autoTo)}`}</LinkButton>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </>
            )
          : (
              <CategoryGrid
                data={data}
                kind={kind}
                usage={usage}
                value={category}
                all={allCats}
                onAll={() => setAllCats(true)}
                onNew={() => setNewCat(true)}
                onChange={(id) => {
                  setCategory(id)
                  setError('')
                }}
              />
            )}

        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} type="date" aria-label="Дата" value={date} onChange={e => setDate(e.target.value)} required />
          <input className={inputCls} aria-label="Комментарий" placeholder="Комментарий" value={note} onChange={e => setNote(e.target.value)} maxLength={120} />
        </div>

        {canExclude && (
          <Switch checked={!excluded} onChange={v => setExcluded(!v)} hint={excluded ? 'Меняет остаток, но не входит в итоги и графики' : undefined}>
            Учитывать в статистике
          </Switch>
        )}

        {error && <ErrorText>{error}</ErrorText>}

        <Actions>
          {tx && (
            <Button
              variant="danger"
              onClick={async () => {
                if (await ask({ title: 'Удалить операцию?', text: 'Остаток счёта пересчитается. Это нельзя отменить.', action: 'Удалить' })) {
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
      {confirmEl}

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
