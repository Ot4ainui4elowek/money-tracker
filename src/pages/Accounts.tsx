import type { Account, AccountSize, AccountView, Store } from '../store'
import type { PageProps } from './shared'
import { useState } from 'react'
import { AccountTile } from '../components/AccountTile'
import { Progress } from '../components/Charts'
import { IconChevronRight, IconScale, IconStar } from '../components/Icons'
import { iconLabel, iconOf } from '../icons'
import { ColorPicker } from '../components/ColorPicker'
import { RecountSheet } from '../components/RecountSheet'
import { Sheet } from '../components/Sheet'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { ACCOUNT_SIZES, balance, convert, totalIn, uid, viewOf } from '../store'
import { Actions, Button, Card, cardPad, Check, cn, Empty, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Segmented, Suffix, Switch } from '../ui'
import { Totals } from './shared'

interface AccountDraft { id?: string, name: string, currency: string, savings: boolean, target: string, initial: string, isDefault: boolean, color: string, view: AccountView }

/** Сохраняем только отличия от вида по умолчанию. */
function cleanView(v: AccountView, hasColor: boolean): { view?: AccountView } {
  const def = viewOf({ color: hasColor ? 'x' : undefined } as Account) as unknown as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && x !== def[k]))
  return Object.keys(out).length ? { view: out as AccountView } : {}
}

const ACCOUNT_ICONS = ['wallet', 'credit-card', 'banknote', 'coins', 'piggy-bank', 'landmark', 'hand-coins', 'briefcase', 'house', 'car', 'plane', 'gift', 'gem', 'smartphone', 'graduation', 'award']

const SIZE_LABEL: Record<AccountSize, string> = { 'sm': 'S', 'md': 'M', 'lg': 'L', 'xl': 'XL', '2xl': '2XL', '3xl': '3XL' }

/** Размер суммы: − / + как у счётчика, по шкале S … 3XL. */
function SizeStepper({ value, onChange }: { value: AccountSize, onChange: (v: AccountSize) => void }) {
  const i = ACCOUNT_SIZES.indexOf(value)
  const step = (d: number) => onChange(ACCOUNT_SIZES[Math.min(ACCOUNT_SIZES.length - 1, Math.max(0, i + d))])
  const btn = 'grid size-11 place-items-center rounded-full bg-surface-2 text-xl transition active:scale-90 disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">Размер суммы</span>
      <div className="flex items-center gap-2" role="group" aria-label="Размер суммы">
        <button type="button" className={btn} onClick={() => step(-1)} disabled={i <= 0} aria-label="Меньше">−</button>
        <output className="w-12 text-center font-semibold tabular-nums" aria-live="polite">{SIZE_LABEL[value]}</output>
        <button type="button" className={btn} onClick={() => step(1)} disabled={i >= ACCOUNT_SIZES.length - 1} aria-label="Больше">+</button>
      </div>
    </div>
  )
}

/** Подпись над сегментом. */
function Seg<T extends string>({ label, value, onChange, options }: { label: string, value: T, onChange: (v: T) => void, options: { value: T, label: string }[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      <Segmented<T> label={label} size="sm" value={value} onChange={onChange} options={options} />
    </div>
  )
}

/** Вид на обзоре: живое превью и каждая часть отдельно; редкое — в «Ещё настройки». */
function ViewEditor({ store, d, set }: { store: Store, d: AccountDraft, set: (p: Partial<AccountDraft>) => void }) {
  const { data } = store
  const v = viewOf({ id: '', name: '', currency: d.currency, savings: d.savings, target: 0, initial: 0, color: d.color || undefined, view: d.view })
  const setView = (p: AccountView) => set({ view: { ...v, ...p } })
  const existing = d.id ? data.accounts.find(a => a.id === d.id) : undefined
  const target = d.savings ? Math.max(0, parseAmount(d.target) || 0) : 0
  const sample: Account = { ...(existing ?? { id: '_preview', initial: 0 }), target, name: d.name || 'Счёт', currency: d.currency, savings: d.savings, color: d.color || undefined }
  const colored = !!d.color
  const bgValue = !colored && (v.bg === 'tint' || v.bg === 'solid') ? 'plain' : v.bg
  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm text-muted">Вид на обзоре</legend>
      <Switch checked={!v.hidden} onChange={on => setView({ hidden: !on })} hint={v.hidden ? 'В итоге всё равно учитывается' : undefined}>Показывать на обзоре</Switch>
      {!v.hidden && (
        <>
          {/* превью остаётся на виду, пока листаешь настройки */}
          <div className="sticky -top-2 z-10 -mx-2 grid grid-cols-2 gap-2 rounded-md border border-line bg-bg p-2" aria-label="Превью">
            <AccountTile data={data} account={sample} view={data.mainCurrency} preview={v} />
          </div>
          <ColorPicker value={d.color} onChange={c => set({ color: c, view: { ...v, bg: c ? (v.bg === 'plain' ? 'tint' : v.bg) : (v.bg === 'tint' || v.bg === 'solid' ? 'plain' : v.bg) } })} label="Цвет" emptyLabel="Нет" />
          <Seg label="Ширина" value={v.wide ? 'full' : 'half'} onChange={w => setView({ wide: w === 'full' })} options={[{ value: 'half', label: 'Половина' }, { value: 'full', label: 'Вся строка' }]} />
          <SizeStepper value={v.size} onChange={size => setView({ size })} />
          <Seg
            label="Фон"
            value={bgValue}
            onChange={bg => setView({ bg })}
            options={[{ value: 'none', label: 'Нет' }, { value: 'plain', label: 'Обычный' }, ...(colored ? [{ value: 'tint' as const, label: 'Оттенок' }, { value: 'solid' as const, label: 'Заливка' }] : [])]}
          />
          <Switch checked={v.border} onChange={border => setView({ border })}>Рамка</Switch>
          {colored && v.bg !== 'solid' && <Switch checked={v.colorText} onChange={colorText => setView({ colorText })}>Сумма цветом счёта</Switch>}

          <details className="group flex flex-col">
            <summary className="flex h-11 cursor-pointer list-none items-center justify-between text-sm font-medium">
              Ещё настройки
              <span className="text-muted transition-transform duration-300 group-open:rotate-90"><IconChevronRight /></span>
            </summary>
            <div className="flex animate-enter flex-col gap-4 pt-2">
              <span className="text-sm text-muted">Показывать</span>
              {d.savings && <Switch checked={v.progress} onChange={progress => setView({ progress })} hint={target > 0 ? undefined : 'Задайте цель копилки выше'}>Прогресс к цели</Switch>}
              <Switch checked={v.chart} onChange={chart => setView({ chart })} hint="Остаток по дням с начала месяца">График за месяц</Switch>
              <Switch checked={v.delta} onChange={delta => setView({ delta })} hint="Сколько пришло и ушло с 1-го числа, без пересчётов">Пришло и ушло за месяц</Switch>
              <Switch checked={v.privacy} onChange={privacy => setView({ privacy })} hint="Вместо суммы «••••», показать — кнопкой с глазиком в углу">Скрывать сумму</Switch>
              <Seg label="Расположение" value={v.layout} onChange={layout => setView({ layout })} options={[{ value: 'stack', label: 'Обычно' }, { value: 'amount-first', label: 'Сумма сверху' }, { value: 'row', label: 'Строка' }]} />
              {v.layout !== 'row' && <Seg label="Выравнивание" value={v.align} onChange={align => setView({ align })} options={[{ value: 'start', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'end', label: 'Справа' }]} />}
              <Seg label="Начертание суммы" value={v.weight} onChange={weight => setView({ weight })} options={[{ value: 'bold', label: 'Жирное' }, { value: 'light', label: 'Тонкое' }, { value: 'mono', label: 'Моно' }]} />
              <Seg label="Округление" value={v.round} onChange={round => setView({ round })} options={[{ value: 'exact', label: 'Точно' }, { value: 'int', label: 'Без копеек' }, { value: 'k', label: 'В тысячах' }]} />
              {colored && <Switch checked={v.accent} onChange={accent => setView({ accent })}>Цветная полоса слева</Switch>}
              <fieldset className="flex min-w-0 flex-col">
                <legend className="mb-2 text-sm text-muted">Иконка</legend>
                <div role="radiogroup" aria-label="Иконка" className="flex flex-wrap gap-2">
                  <button type="button" role="radio" aria-checked={!v.icon} onClick={() => setView({ icon: '' })} className={iconCls}>Нет</button>
                  {ACCOUNT_ICONS.map((key) => {
                    const Icon = iconOf(key)
                    return (
                      <button key={key} type="button" role="radio" aria-checked={v.icon === key} aria-label={iconLabel(key)} title={iconLabel(key)} onClick={() => setView({ icon: key })} className={cn(iconCls, 'w-10 px-0')}>
                        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            </div>
          </details>
        </>
      )}
    </fieldset>
  )
}

const iconCls = 'grid h-10 place-items-center rounded-full border border-line px-3.5 text-sm transition-colors aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg'

function AccountSheet({ store, draft, onClose }: { store: Store, draft: AccountDraft, onClose: () => void }) {
  const { data } = store
  const [d, setD] = useState(draft)
  const [error, setError] = useState('')
  const used = d.id ? data.txs.some(t => t.accountId === d.id || t.toAccountId === d.id) : false
  const set = (patch: Partial<AccountDraft>) => {
    setD({ ...d, ...patch })
    setError('')
  }
  const sym = symbolOf(data, d.currency)
  const [removing, setRemoving] = useState(false)

  if (removing && d.id) {
    const self = data.accounts.find(a => a.id === d.id)!
    return <DeleteAccount store={store} account={self} used={used} onBack={() => setRemoving(false)} onDone={onClose} />
  }

  return (
    <Sheet title={d.id ? 'Счёт' : d.savings ? 'Новая копилка' : 'Новый счёт'} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          const name = d.name.trim()
          if (!name)
            return setError('Введите название')
          const raw = d.initial.trim()
          const initial = raw ? parseAmount(raw.replace(/^[−-]/, '')) * (/^[−-]/.test(raw) ? -1 : 1) : 0
          if (!Number.isFinite(initial))
            return setError('Проверьте начальный остаток')
          const id = d.id ?? uid()
          store.saveAccount({ id, name, currency: d.currency, savings: d.savings, target: d.savings ? Math.max(0, parseAmount(d.target) || 0) : 0, initial, ...(d.color ? { color: d.color } : {}), ...(cleanView(d.view, !!d.color)) })
          if (d.isDefault && !d.savings)
            store.update(x => ({ ...x, defaultAccountId: id }))
          onClose()
        }}
      >
        <div className="flex flex-col gap-2">
          <Segmented<'acc' | 'jar'>
            label="Тип счёта"
            value={d.savings ? 'jar' : 'acc'}
            onChange={v => set({ savings: v === 'jar' })}
            options={[{ value: 'acc', label: 'Счёт' }, { value: 'jar', label: 'Копилка', tone: 'saving' }]}
          />
          <Muted>{d.savings ? 'Отложенные деньги: не входят в «свободные», пополняются переводом.' : 'Кошелёк, карта, наличные — то, с чего вы тратите.'}</Muted>
        </div>
        <Field label="Название">
          <input className={inputCls} autoFocus={!d.id} maxLength={40} value={d.name} onChange={e => set({ name: e.target.value })} placeholder={d.savings ? 'Например, «Отпуск»' : 'Например, «Карта» или «Наличные $»'} />
        </Field>
        <Field label="Валюта" hint={used ? 'По счёту уже есть операции, валюту не поменять.' : undefined}>
          <select className={inputCls} value={d.currency} onChange={e => set({ currency: e.target.value })} disabled={used}>
            {data.currencies.map(c => <option key={c.code} value={c.code}>{`${c.symbol} — ${c.name}`}</option>)}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Начальный остаток">
            <Suffix suffix={sym}>
              <input className={cn(inputCls, 'pr-14')} inputMode="decimal" value={d.initial} onChange={e => set({ initial: e.target.value.replace(/[^\d.,\s−-]/g, '') })} placeholder="0" />
            </Suffix>
          </Field>
          {d.savings && (
            <Field label="Цель (необязательно)">
              <Suffix suffix={sym}>
                <input className={cn(inputCls, 'pr-14')} inputMode="decimal" value={d.target} onChange={e => set({ target: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="Сколько накопить" />
              </Suffix>
            </Field>
          )}
        </div>
        <ViewEditor store={store} d={d} set={set} />
        {!d.savings && <Check checked={d.isDefault} onChange={v => set({ isDefault: v })}>Тратить с этого счёта по умолчанию</Check>}
        {error && <ErrorText>{error}</ErrorText>}
        <Actions>
          {d.id && (
            <Button
              variant="danger"
              onClick={() => setRemoving(true)}
            >
              Удалить
            </Button>
          )}
          <Button type="submit" variant="primary">Сохранить</Button>
        </Actions>
      </form>
    </Sheet>
  )
}

function DeleteAccount({ store, account, used, onBack, onDone }: { store: Store, account: Account, used: boolean, onBack: () => void, onDone: () => void }) {
  const { data } = store
  const others = data.accounts.filter(a => a.id !== account.id)
  const b = balance(data, account.id)
  // по умолчанию — счёт в той же валюте, сначала обычный счёт по умолчанию
  const pick = others.find(a => a.id === data.defaultAccountId && a.currency === account.currency)
    ?? others.find(a => !a.savings && a.currency === account.currency)
    ?? others.find(a => a.currency === account.currency)
    ?? others.find(a => a.id === data.defaultAccountId)
    ?? others[0]
  const [to, setTo] = useState(pick && (b !== 0 || used) ? pick.id : '')
  const target = others.find(a => a.id === to)
  const cross = !!target && target.currency !== account.currency && b !== 0
  const autoRate = target ? convert(data, 1, account.currency, target.currency) : 1
  // свой курс обмена остатка; пусто — текущий курс из настроек
  const [rateText, setRateText] = useState('')
  const rate = rateText.trim() ? parseAmount(rateText) : autoRate
  const rateOk = rate > 0
  const moved = target ? (cross ? Math.round(b * rate * 100) / 100 : convert(data, b, account.currency, target.currency)) : 0

  return (
    <Sheet title={`Удалить «${account.name}»`} onClose={onBack}>
      <div className="flex flex-col gap-5">
        <p className="text-sm">
          На счёте
          {' '}
          <strong className={cn('tabular-nums', b < 0 && 'text-expense')}>{money(data, b, account.currency)}</strong>
          {used ? ' и есть операции.' : '.'}
        </p>
        {others.length > 0 && (b !== 0 || used) && (
          <Field label="Куда перенести остаток и операции">
            <select className={inputCls} value={to} onChange={e => setTo(e.target.value)}>
              {others.map(a => <option key={a.id} value={a.id}>{`${a.name} · ${symbolOf(data, a.currency)}`}</option>)}
              <option value="">Никуда — удалить вместе с операциями</option>
            </select>
          </Field>
        )}
        {cross && (
          <Field label={`Курс обмена остатка: 1 ${symbolOf(data, account.currency)} =`} hint="Если меняли деньги по другому курсу, впишите его. Старые операции пересчитаются по курсу из настроек — итоги и графики от этого не изменятся.">
            <Suffix suffix={symbolOf(data, target.currency)}>
              <input className={cn(inputCls, 'pr-14')} inputMode="decimal" value={rateText} placeholder={formatRate(autoRate)} onChange={e => setRateText(e.target.value.replace(/[^\d.,\s]/g, ''))} />
            </Suffix>
          </Field>
        )}
        <Muted>
          {target
            ? `Станет на «${target.name}»: ${money(data, balance(data, target.id) + moved, target.currency)}. История и статистика сохранятся.`
            : b !== 0 || used
              ? 'Остаток пропадёт, операции счёта удалятся из истории и статистики. Это нельзя отменить.'
              : 'Счёт пустой, операций нет.'}
        </Muted>
        <Actions>
          <Button onClick={onBack}>Отмена</Button>
          <Button
            variant="danger"
            disabled={cross && !rateOk}
            onClick={() => {
              store.deleteAccount(account.id, to || undefined, cross && rateText.trim() ? rate : undefined)
              onDone()
            }}
          >
            {target ? 'Перенести и удалить' : 'Удалить'}
          </Button>
        </Actions>
      </div>
    </Sheet>
  )
}

export default function AccountsPage({ store, view, setView, newTx }: PageProps) {
  const { data } = store
  const [draft, setDraft] = useState<AccountDraft | null>(null)
  const [recount, setRecount] = useState(false)
  const regular = data.accounts.filter(a => !a.savings)
  const savings = data.accounts.filter(a => a.savings)
  const fmt = (n: number) => money(data, n, view)
  const toInput = (n: number) => (n ? String(n).replace('.', ',') : '')
  const free = totalIn(data, view, a => !a.savings)
  const stash = totalIn(data, view, a => a.savings)

  const create = (isSavings: boolean) => setDraft({ name: '', currency: data.mainCurrency, savings: isSavings, target: '', initial: '', isDefault: !isSavings && !regular.length, color: '', view: {} })
  const edit = (a: Account) => setDraft({ id: a.id, name: a.name, currency: a.currency, savings: a.savings, target: toInput(a.target), initial: toInput(a.initial), isDefault: a.id === data.defaultAccountId, color: a.color ?? '', view: a.view ?? {} })
  const defaultFrom = (cur: string) => (regular.find(a => a.id === data.defaultAccountId) ?? regular.find(a => a.currency === cur) ?? regular[0])?.id

  // Нажатие на любое место карточки открывает счёт: кнопка-название растянута на всю карточку, кнопки действий лежат поверх
  const stretch = 'after:absolute after:inset-0 after:rounded-lg after:transition-colors hover:after:bg-fg/3 active:after:bg-fg/5 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-fg'
  const cardCls = cn(cardPad, 'relative flex flex-col gap-4')

  const showBalance = (a: Account, b: number) => (
    <span className="flex shrink-0 flex-col items-end">
      <strong className={cn('text-lg font-semibold tabular-nums', b < 0 ? 'text-expense' : a.savings && 'text-saving')}>{money(data, b, a.currency)}</strong>
      {a.currency !== view && <span className="text-xs text-muted tabular-nums">≈ {fmt(convert(data, b, a.currency, view))}</span>}
    </span>
  )

  return (
    <>
      <Totals data={data} view={view} setView={setView} total={fmt(free + stash)} free={fmt(free)} stash={fmt(stash)} />
      {data.accounts.length > 0 && (
        <Button onClick={() => setRecount(true)}>
          <IconScale />
          Пересчитать деньги
        </Button>
      )}

      <section>
        <SectionTitle action={<LinkButton onClick={() => create(false)}>Добавить</LinkButton>}>Счета</SectionTitle>
        {!regular.length && <Empty>Добавьте счёт, с которого тратите: карта, наличные…</Empty>}
        <div className="grid gap-3 md:grid-cols-2">
          {regular.map((a) => {
            const b = balance(data, a.id)
            return (
              <Card key={a.id} className={cardCls}>
                <div className="flex items-start justify-between gap-3">
                  <button type="button" className={cn('flex min-w-0 flex-col items-start text-left', stretch)} onClick={() => edit(a)} aria-label={`Изменить или удалить счёт ${a.name}`}>
                    <span className="flex max-w-full items-center gap-1.5 font-medium">
                      <span className="truncate">{a.name}</span>
                      {a.id === data.defaultAccountId && <span title="Счёт по умолчанию"><IconStar /></span>}
                    </span>
                    <span className="text-sm text-muted">{data.currencies.find(c => c.code === a.currency)?.name}</span>
                  </button>
                  {showBalance(a, b)}
                </div>
                <div className="relative grid grid-cols-2 gap-2">
                  <Button className="h-10 text-sm" onClick={() => newTx({ kind: 'expense', accountId: a.id })}>Потратить</Button>
                  <Button className="h-10 text-sm" disabled={data.accounts.length < 2} onClick={() => newTx({ kind: 'transfer', accountId: a.id })}>Перевести</Button>
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      <section>
        <SectionTitle action={<LinkButton onClick={() => create(true)}>Добавить</LinkButton>}>Копилки</SectionTitle>
        {!savings.length && <Empty>Создайте копилку: «Подушка», «Отпуск», «Ремонт»…</Empty>}
        <div className="grid gap-3 md:grid-cols-2">
          {savings.map((j) => {
            const bal = balance(data, j.id)
            const from = defaultFrom(j.currency)
            return (
              <Card key={j.id} className={cardCls}>
                <div className="flex items-start justify-between gap-3">
                  <button type="button" className={cn('min-w-0 truncate text-left font-medium', stretch)} onClick={() => edit(j)} aria-label={`Изменить или удалить копилку ${j.name}`}>{j.name}</button>
                  {showBalance(j, bal)}
                </div>
                {j.target > 0 && (
                  <div className="flex flex-col gap-2">
                    <Progress value={bal} max={j.target} />
                    <Muted>
                      {bal >= j.target
                        ? 'Цель достигнута'
                        : `Осталось ${money(data, j.target - bal, j.currency)} из ${money(data, j.target, j.currency)} · ${Math.floor((bal / j.target) * 100)}%`}
                    </Muted>
                  </div>
                )}
                <div className="relative grid grid-cols-2 gap-2">
                  <Button variant="saving" className="h-10 text-sm" disabled={!from} onClick={() => newTx({ kind: 'transfer', accountId: from, toAccountId: j.id })}>Отложить</Button>
                  <Button className="h-10 text-sm" disabled={bal <= 0 || !from} onClick={() => newTx({ kind: 'transfer', accountId: j.id, toAccountId: from })}>Забрать</Button>
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      {recount && <RecountSheet store={store} view={view} onClose={() => setRecount(false)} />}
      {draft && <AccountSheet store={store} draft={draft} onClose={() => setDraft(null)} />}
    </>
  )
}
