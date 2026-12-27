import type { ReactNode } from 'react'
import type { Data, Kind, Store, Tx } from '../store'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { accountOf, balance, childrenOf, convert, rootOf, todayISO, uid } from '../store'
import { btnVariants, Button, Chip, Chips, cn, ErrorText, LinkButton, Segmented, Switch } from '../ui'
import { CategorySheet } from './Categories'
import { CategoryIcon } from './CategoryIcon'
import { useConfirm } from './Confirm'
import { IconBackspace, IconCheck, IconChevronRight, IconMore, IconPlus, IconSavings } from './Icons'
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
/** Сумма с пробелами между тысячами: «12500,5» → «12 500,5». */
const pretty = (s: string) => s.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+(?!\d))/g, ' '))

/** Нажатие клавиши цифровой клавиатуры: не больше 9 цифр до запятой и 2 после. */
function typeKey(s: string, k: string): string {
  if (k === 'del')
    return s.slice(0, -1)
  const [int, frac] = s.split(',')
  if (k === ',')
    return frac !== undefined ? s : `${int || '0'},`
  if (frac !== undefined)
    return frac.length >= 2 || k === '000' ? s : s + k
  if (k === '000')
    return !int || int === '0' || int.length > 6 ? s : s + k
  if (int.length >= 9)
    return s
  return int === '0' ? k : s + k
}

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
  onNew: (parentId?: string) => void
  onChange: (id: string) => void
}) {
  // в плитках — категории верхнего уровня; подкатегории выбранной — строкой ниже
  const root = value ? rootOf(data, value) : ''
  const subs = root ? childrenOf(data, root).sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0)) : []
  const list = data.categories.filter(c => c.kind === kind && !c.parentId).sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
  const more = !all && list.length > LIMIT + 1
  let shown = more ? list.slice(0, LIMIT) : list
  // выбранная категория всегда на виду
  if (more && root && !shown.some(c => c.id === root)) {
    const sel = list.find(c => c.id === root)
    if (sel)
      shown = [...shown.slice(0, LIMIT - 1), sel]
  }
  const tile = 'flex min-w-0 animate-fade flex-col items-center gap-1 rounded-md px-1 py-2 text-xs transition active:scale-95 active:bg-surface-2'
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Категория" className="grid grid-cols-4 gap-1">
        {shown.map(c => (
          <button key={c.id} type="button" role="radio" aria-checked={root === c.id} onClick={() => onChange(c.id)} className={cn(tile, 'aria-checked:bg-surface-2 aria-checked:font-medium *:first:transition-transform aria-checked:*:first:scale-110')}>
            <CategoryIcon data={data} id={c.id} />
            <span className="w-full truncate text-center">{c.name}</span>
          </button>
        ))}
        <button type="button" onClick={() => (more ? onAll() : onNew())} className={cn(tile, 'text-muted')}>
          <span className="grid size-10 place-items-center rounded-md border border-dashed border-line">{more ? <IconMore /> : <IconPlus />}</span>
          <span>{more ? `Ещё ${list.length - shown.length}` : 'Новая'}</span>
        </button>
      </div>
      {subs.length > 0 && (
        <Chips role="radiogroup" aria-label="Подкатегория" className="animate-enter">
          <Chip soft role="radio" aria-checked={value === root} onClick={() => onChange(root)}>
            <CategoryIcon data={data} id={root} size="sm" />
            Общее
          </Chip>
          {subs.map(c => (
            <Chip key={c.id} soft role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)}>
              <CategoryIcon data={data} id={c.id} size="sm" />
              {c.name}
            </Chip>
          ))}
          <Chip className="border-dashed text-muted" aria-label="Новая подкатегория" onClick={() => onNew(root)}>+</Chip>
        </Chips>
      )}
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
  const [target, setTarget] = useState<'amount' | 'to'>('amount')
  // клавиатура компьютера: цифры, запятая, стереть, Enter
  const pressRef = useRef<(k: string) => void>(() => {})
  const submitRef = useRef<() => void>(() => {})
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest('input, textarea, select'))
        return
      const k = /^\d$/.test(e.key) ? e.key : e.key === ',' || e.key === '.' ? ',' : e.key === 'Backspace' ? 'del' : e.key === 'Enter' ? 'enter' : ''
      if (!k)
        return
      e.preventDefault()
      if (k === 'enter')
        submitRef.current()
      else
        pressRef.current(k)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // «Серая» запись: меняет остаток, но не входит в статистику. Доступно для любого дохода и расхода
  const [excluded, setExcluded] = useState(tx?.excluded === true)
  const canExclude = kind !== 'transfer'
  const [allCats, setAllCats] = useState(false)
  // Категории — сначала самые частые
  const usage = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of data.txs) {
      m.set(t.category, (m.get(t.category) ?? 0) + 1)
      // операции подкатегорий поднимают и саму категорию
      const root = rootOf(data, t.category)
      if (root !== t.category)
        m.set(root, (m.get(root) ?? 0) + 1)
    }
    return m
  }, [data])
  // новая категория; строка — id категории, внутри которой её создаём
  const [newCat, setNewCat] = useState<string | null>(null)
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

  const submit = () => {
    if (!(value > 0))
      return setError('Введите сумму больше нуля')
    if (!from)
      return setError('Выберите счёт')
    if (kind === 'transfer') {
      if (!to)
        return setError('Выберите, куда перевести')
      if (!(toValue > 0)) {
        setTarget('to')
        return setError('Введите, сколько получили на счёт')
      }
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

  // Клавиши пишут в сумму или, при обмене валют, в «сколько получили»
  const editing = cross && target === 'to' ? 'to' : 'amount'
  const press = (k: string) => {
    setError('')
    if (editing === 'to')
      setToAmount(v => typeKey(v, k))
    else
      setAmount(v => typeKey(v, k))
  }
  pressRef.current = press
  submitRef.current = submit

  const symbol = from ? symbolOf(data, from.currency) : ''
  const key = 'grid h-12 place-items-center rounded-md bg-surface-2 text-xl font-medium tabular-nums transition select-none active:scale-95 active:bg-line'

  const head = (
    <Segmented<Kind>
      label="Тип операции"
      value={kind}
      onChange={(k) => {
        setKind(k)
        setError('')
        setCategory('')
        setTarget('amount')
        if (k === 'transfer' && toAccountId === accountId)
          setToAccountId(data.accounts.find(a => a.id !== accountId)?.id ?? '')
      }}
      options={[
        { value: 'expense', label: 'Расход', tone: 'expense' },
        { value: 'income', label: 'Доход', tone: 'income' },
        { value: 'transfer', label: 'Перевод', tone: 'saving' },
      ]}
    />
  )

  const foot = (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        {kind === 'transfer'
          ? <span className="text-sm text-muted">{from && to ? `${from.name} → ${to.name}` : ''}</span>
          : (
              // счёт — родной выбор телефона: на iPhone колесо, на Android список
              <label className="relative flex h-10 min-w-0 shrink items-center gap-1.5 rounded-full border border-line px-3.5 text-sm">
                {from?.savings && <IconSavings />}
                <span className="truncate">{from?.name ?? 'Счёт'}</span>
                {from && <span className="shrink-0 text-xs text-muted tabular-nums">{money(data, balance(data, from.id, tx?.id), from.currency)}</span>}
                <span className="shrink-0 rotate-90 text-muted"><IconChevronRight /></span>
                <select
                  aria-label={kind === 'income' ? 'На счёт' : 'Со счёта'}
                  className="absolute inset-0 cursor-pointer text-base opacity-0"
                  value={accountId}
                  onChange={(e) => {
                    setAccountId(e.target.value)
                    setError('')
                  }}
                >
                  {data.accounts.map(a => <option key={a.id} value={a.id}>{`${a.name} · ${money(data, balance(data, a.id), a.currency)}`}</option>)}
                </select>
              </label>
            )}
        <button
          type="button"
          onClick={() => setTarget('amount')}
          aria-label="Сумма"
          className={cn('flex min-w-0 shrink-0 items-baseline gap-1.5 text-3xl font-semibold tracking-tight tabular-nums transition-colors', editing === 'amount' ? (amount ? 'text-fg' : 'text-muted') : 'text-muted')}
        >
          <span aria-live="polite">{pretty(amount) || '0'}</span>
          <span className="text-2xl font-medium text-muted">{symbol}</span>
        </button>
      </div>
      {left !== null && left < 0 && <p className="-mt-2 text-right text-xs text-expense">{`На счёте станет ${money(data, left, from!.currency)}`}</p>}
      <div className="grid grid-cols-2 gap-2">
        <input className="h-10 w-full min-w-0 rounded-md bg-surface-2 px-3 text-base text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fg" type="date" aria-label="Дата" value={date} onChange={e => setDate(e.target.value)} required />
        <input className="h-10 w-full min-w-0 rounded-md bg-surface-2 px-3 text-base text-fg placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fg" aria-label="Комментарий" placeholder="Комментарий" value={note} onChange={e => setNote(e.target.value)} maxLength={120} enterKeyHint="done" />
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Цифры">
        {['1', '2', '3'].map(d => <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>)}
        <button type="button" className={key} onClick={() => press('del')} aria-label="Стереть"><IconBackspace /></button>
        {['4', '5', '6'].map(d => <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>)}
        {/* галочка занимает всю высоту под «стереть» */}
        <button type="button" onClick={submit} aria-label={tx ? 'Сохранить' : 'Добавить'} className={cn('row-span-3 grid place-items-center rounded-md transition active:scale-97', btnVariants[kind])}>
          <IconCheck />
        </button>
        {['7', '8', '9'].map(d => <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>)}
        <button type="button" className={key} onClick={() => press(',')} aria-label="Запятая">,</button>
        <button type="button" className={key} onClick={() => press('0')}>0</button>
        <button type="button" className={key} onClick={() => press('000')}>000</button>
      </div>
    </div>
  )

  return (
    <Sheet title={tx ? 'Изменить операцию' : 'Новая операция'} onClose={onClose} head={head} foot={foot}>
      <div className="flex flex-col gap-5 pb-4">
        {kind === 'transfer'
          ? (
              <>
                <AccountChips
                  data={data}
                  value={accountId}
                  label="Откуда"
                  onChange={(id) => {
                    setAccountId(id)
                    setToAmount('')
                    if (id === toAccountId)
                      setToAccountId(data.accounts.find(a => a.id !== id)?.id ?? '')
                  }}
                />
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
                    <span className="text-sm text-muted">{`Сколько получили на «${to!.name}»`}</span>
                    {/* поле заполняется той же клавиатурой: нажмите на него, чтобы печатать сюда */}
                    <button
                      type="button"
                      onClick={() => setTarget('to')}
                      aria-pressed={editing === 'to'}
                      className={cn('flex h-12 items-center justify-between rounded-md border bg-surface px-3.5 text-left text-lg font-semibold tabular-nums transition-colors', editing === 'to' ? 'border-fg' : 'border-line', toAmount ? 'text-fg' : 'text-muted')}
                    >
                      <span>{pretty(toAmount) || (autoTo > 0 ? pretty(toInput(autoTo)) : '0')}</span>
                      <span className="text-base font-medium text-muted">{symbolOf(data, to!.currency)}</span>
                    </button>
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
                onNew={parentId => setNewCat(parentId ?? '')}
                onChange={(id) => {
                  setCategory(id)
                  setError('')
                }}
              />
            )}

        {canExclude && (
          <Switch checked={!excluded} onChange={v => setExcluded(!v)} hint={excluded ? 'Меняет остаток, но не входит в итоги и графики' : undefined}>
            Учитывать в статистике
          </Switch>
        )}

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
            Удалить операцию
          </Button>
        )}
      </div>
      {confirmEl}

      {newCat !== null && kind !== 'transfer' && (
        <CategorySheet
          store={store}
          cat={{ id: newCatId, name: '', kind, icon: 'tag', ...(newCat ? { parentId: newCat } : {}) }}
          onClose={() => setNewCat(null)}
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
