import type { Account, AccountLook, Store } from '../store'
import type { PageProps } from './shared'
import { useState } from 'react'
import { Progress } from '../components/Charts'
import { IconScale, IconStar } from '../components/Icons'
import { ColorPicker } from '../components/ColorPicker'
import { RecountSheet } from '../components/RecountSheet'
import { Sheet } from '../components/Sheet'
import { formatRate, money, parseAmount, symbolOf } from '../format'
import { balance, convert, totalIn, uid } from '../store'
import { Actions, Button, Card, cardPad, Check, cn, Empty, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Segmented, Suffix } from '../ui'
import { Totals } from './shared'

interface AccountDraft { id?: string, name: string, currency: string, savings: boolean, target: string, initial: string, isDefault: boolean, color: string, look: AccountLook }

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
          store.saveAccount({ id, name, currency: d.currency, savings: d.savings, target: d.savings ? Math.max(0, parseAmount(d.target) || 0) : 0, initial, ...(d.color ? { color: d.color } : {}), ...(d.look !== 'tile' ? { look: d.look } : {}) })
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
        <div className="flex flex-col gap-2">
          <span className="text-sm text-muted">Вид на обзоре</span>
          <Segmented<AccountLook>
            label="Вид на обзоре"
            size="sm"
            value={d.look}
            onChange={v => set({ look: v })}
            options={[{ value: 'tile', label: 'Плитка' }, { value: 'wide', label: 'Крупно' }, { value: 'hidden', label: 'Скрыть' }]}
          />
          <Muted>{d.look === 'wide' ? 'Во всю ширину, сумма крупным шрифтом.' : d.look === 'hidden' ? 'На обзоре не показывается, в итоге учитывается.' : 'Небольшая карточка, по две в ряд.'}</Muted>
        </div>
        {d.look !== 'hidden' && <ColorPicker value={d.color} onChange={v => set({ color: v })} label="Цвет карточки на обзоре" emptyLabel="Нет" />}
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

  const create = (isSavings: boolean) => setDraft({ name: '', currency: data.mainCurrency, savings: isSavings, target: '', initial: '', isDefault: !isSavings && !regular.length, color: '', look: 'tile' })
  const edit = (a: Account) => setDraft({ id: a.id, name: a.name, currency: a.currency, savings: a.savings, target: toInput(a.target), initial: toInput(a.initial), isDefault: a.id === data.defaultAccountId, color: a.color ?? '', look: a.look ?? 'tile' })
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
