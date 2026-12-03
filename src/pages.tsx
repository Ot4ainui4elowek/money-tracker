import type { ChangeEvent } from 'react'
import type { TxPreset } from './components/TxSheet'
import type { Account, Currency, Data, Kind, Store, Tx } from './store'
import { useMemo, useRef, useState } from 'react'
import { Donut, MonthBars, Progress } from './components/Charts'
import { IconArrowDown, IconArrowUp, IconChevronLeft, IconChevronRight, IconDownload, IconPhone, IconShare, IconTrash, IconUpload } from './components/Icons'
import { Sheet } from './components/Sheet'
import { TxList } from './components/TxList'
import { formatRate, money, monthTitle, parseAmount, symbolOf } from './format'
import { useInstall } from './hooks'
import { accountOf, balance, byCategory, convert, monthKey, parseData, savedIn, shiftMonth, sortTxs, sumKind, todayISO, totalIn, uid } from './store'

export interface PageProps {
  store: Store
  month: string
  setMonth: (m: string) => void
  /** Валюта, в которой показываем итоги */
  view: string
  setView: (code: string) => void
  openTx: (t: Tx) => void
  newTx: (preset: TxPreset) => void
}

function MonthSwitch({ month, setMonth }: { month: string, setMonth: (m: string) => void }) {
  const current = monthKey(todayISO())
  return (
    <div className="month-switch">
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Предыдущий месяц"><IconChevronLeft /></button>
      <button type="button" className="month-title" onClick={() => setMonth(current)} aria-label="Вернуться к текущему месяцу" disabled={month === current}>
        {monthTitle(month)}
      </button>
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Следующий месяц"><IconChevronRight /></button>
    </div>
  )
}

/** Валюты, в которых есть смысл показывать итоги: основная + валюты счетов. */
function viewCurrencies(data: Data): string[] {
  return [...new Set([data.mainCurrency, ...data.accounts.map(a => a.currency)])]
}

function ViewSwitch({ data, view, setView }: { data: Data, view: string, setView: (c: string) => void }) {
  const list = viewCurrencies(data)
  if (list.length < 2)
    return null
  return (
    <div className="view-switch" role="radiogroup" aria-label="Показывать суммы в валюте">
      {list.map(c => (
        <button key={c} type="button" role="radio" aria-checked={view === c} className="view-opt" onClick={() => setView(c)} title={c}>
          {symbolOf(data, c)}
        </button>
      ))}
    </div>
  )
}

function AccountCard({ data, a, view, onClick }: { data: Data, a: Account, view: string, onClick?: () => void }) {
  const b = balance(data, a.id)
  return (
    <button type="button" className={`acc-card card ${a.savings ? 'acc-savings' : ''}`} onClick={onClick}>
      <span className="acc-name">
        {a.savings ? '◎ ' : ''}
        {a.name}
        {a.id === data.defaultAccountId && <span className="acc-star" title="Счёт по умолчанию">★</span>}
      </span>
      <strong className={b < 0 ? 'neg' : ''}>{money(data, b, a.currency)}</strong>
      {a.currency !== view && <span className="muted small">≈ {money(data, convert(data, b, a.currency, view), view)}</span>}
    </button>
  )
}

// ---------- Обзор ----------

export function HomePage({ store, month, setMonth, view, setView, openTx, newTx }: PageProps) {
  const { data } = store
  const fmt = (n: number, signed = false) => money(data, n, view, signed)
  const monthTxs = useMemo(() => data.txs.filter(t => monthKey(t.date) === month), [data.txs, month])
  const income = sumKind(data, monthTxs, 'income', view)
  const expense = sumKind(data, monthTxs, 'expense', view)
  const saved = savedIn(data, monthTxs, view)
  const free = totalIn(data, view, a => !a.savings)
  const stash = totalIn(data, view, a => a.savings)
  const cats = byCategory(data, monthTxs, 'expense', view)
  const recent = sortTxs(monthTxs).slice(0, 6)
  const multi = new Set(data.accounts.map(a => a.currency)).size > 1

  const bars = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5)
    const txs = data.txs.filter(t => monthKey(t.date) === m)
    return { month: m, income: sumKind(data, txs, 'income', view), expense: sumKind(data, txs, 'expense', view) }
  }), [data, month, view])

  return (
    <>
      <section className="hero card">
        <div className="hero-top">
          <p className="muted small">Всего денег</p>
          <ViewSwitch data={data} view={view} setView={setView} />
        </div>
        <p className={`hero-value ${free + stash < 0 ? 'neg' : ''}`} aria-live="polite">{fmt(free + stash)}</p>
        <div className="hero-split">
          <span>
            <span className="muted small">Свободные</span>
            <strong>{fmt(free)}</strong>
          </span>
          <a className="hero-jar" href="#/accounts">
            <span className="small">Отложено</span>
            <strong>{fmt(stash)}</strong>
          </a>
        </div>
        {multi && <p className="muted small hero-note">По вашим курсам</p>}
      </section>

      {data.accounts.length > 0 && (
        <section>
          <h2 className="section-title row-between">
            Счета
            <a href="#/accounts" className="link">Все</a>
          </h2>
          <div className="acc-strip scroll-x">
            {data.accounts.map(a => (
              <AccountCard key={a.id} data={data} a={a} view={view} onClick={() => newTx({ kind: 'expense', accountId: a.savings ? undefined : a.id })} />
            ))}
          </div>
        </section>
      )}

      <MonthSwitch month={month} setMonth={setMonth} />

      <section className="stats">
        <button type="button" className="stat card stat-income" onClick={() => newTx({ kind: 'income' })}>
          <span className="stat-icon"><IconArrowDown /></span>
          <span className="muted small">Доходы</span>
          <strong>{fmt(income)}</strong>
        </button>
        <button type="button" className="stat card stat-expense" onClick={() => newTx({ kind: 'expense' })}>
          <span className="stat-icon"><IconArrowUp /></span>
          <span className="muted small">Расходы</span>
          <strong>{fmt(expense)}</strong>
        </button>
        <button type="button" className="stat card stat-saving" onClick={() => newTx({ kind: 'transfer' })}>
          <span className="stat-icon">◎</span>
          <span className="muted small">Отложено</span>
          <strong>{fmt(saved, saved < 0)}</strong>
        </button>
      </section>

      <div className="grid2">
        <section className="card pad">
          <h2 className="section-title">Куда ушли деньги</h2>
          {cats.length
            ? <Donut items={cats} total={expense} fmt={n => fmt(n)} />
            : <p className="empty">В этом месяце расходов нет</p>}
        </section>

        <section className="card pad">
          <h2 className="section-title">
            За полгода
            <span className="legend-inline">
              <span><i className="legend-dot dot-income" />доходы</span>
              <span><i className="legend-dot dot-expense" />расходы</span>
            </span>
          </h2>
          <MonthBars months={bars} current={month} onPick={setMonth} />
          {income > 0 && (
            <p className="muted small rate">
              Отложено
              {' '}
              <strong className="accent">{Math.max(0, Math.round((saved / income) * 100))}%</strong>
              {' '}
              дохода за месяц
            </p>
          )}
        </section>
      </div>

      <section>
        <h2 className="section-title row-between">
          Последние операции
          {monthTxs.length > recent.length && <a href="#/history" className="link">Все</a>}
        </h2>
        <TxList txs={recent} data={data} view={view} onOpen={openTx} empty="Добавьте первую операцию кнопкой «+»" />
      </section>
    </>
  )
}

// ---------- История ----------

const FILTERS: { id: Kind | 'all', label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'expense', label: 'Расходы' },
  { id: 'income', label: 'Доходы' },
  { id: 'transfer', label: 'Переводы' },
]

export function HistoryPage({ store, month, setMonth, view, openTx }: PageProps) {
  const { data } = store
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const [acc, setAcc] = useState('')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  const txs = useMemo(() => sortTxs(data.txs.filter((t) => {
    if (monthKey(t.date) !== month && !q)
      return false
    if (filter !== 'all' && t.kind !== filter)
      return false
    if (acc && t.accountId !== acc && t.toAccountId !== acc)
      return false
    if (!q)
      return true
    const names = [accountOf(data, t.accountId)?.name, accountOf(data, t.toAccountId)?.name].join(' ')
    return `${t.category} ${names} ${t.note} ${t.amount}`.toLowerCase().includes(q)
  })), [data, month, filter, acc, q])

  return (
    <>
      {!q && <MonthSwitch month={month} setMonth={setMonth} />}
      <input className="input search" type="search" placeholder="Поиск по всем месяцам" value={query} onChange={e => setQuery(e.target.value)} aria-label="Поиск операций" />
      <div className="chips scroll-x" role="radiogroup" aria-label="Тип операций">
        {FILTERS.map(f => (
          <button key={f.id} type="button" role="radio" className="chip" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {data.accounts.length > 1 && (
        <div className="chips scroll-x" role="radiogroup" aria-label="Счёт">
          <button type="button" role="radio" className="chip" aria-checked={!acc} onClick={() => setAcc('')}>Все счета</button>
          {data.accounts.map(a => (
            <button key={a.id} type="button" role="radio" className="chip" aria-checked={acc === a.id} onClick={() => setAcc(a.id)}>{a.name}</button>
          ))}
        </div>
      )}
      <TxList txs={txs} data={data} view={view} onOpen={openTx} empty={q ? 'Ничего не нашлось' : 'В этом месяце операций нет'} />
    </>
  )
}

// ---------- Счета ----------

interface AccountDraft { id?: string, name: string, currency: string, savings: boolean, target: string, initial: string, isDefault: boolean }

function AccountSheet({ store, draft, onClose }: { store: Store, draft: AccountDraft, onClose: () => void }) {
  const { data } = store
  const [d, setD] = useState(draft)
  const [error, setError] = useState('')
  const used = d.id ? data.txs.some(t => t.accountId === d.id || t.toAccountId === d.id) : false
  const set = (patch: Partial<AccountDraft>) => setD({ ...d, ...patch })

  return (
    <Sheet title={d.id ? 'Счёт' : d.savings ? 'Новая копилка' : 'Новый счёт'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const name = d.name.trim()
          if (!name)
            return setError('Введите название')
          const initial = d.initial.trim() ? parseAmount(d.initial.replace(/^[−-]/, '')) * (/^[−-]/.test(d.initial.trim()) ? -1 : 1) : 0
          if (!Number.isFinite(initial))
            return setError('Проверьте начальный остаток')
          const id = d.id ?? uid()
          store.saveAccount({ id, name, currency: d.currency, savings: d.savings, target: d.savings ? Math.max(0, parseAmount(d.target) || 0) : 0, initial })
          if (d.isDefault && !d.savings)
            store.update(x => ({ ...x, defaultAccountId: id }))
          onClose()
        }}
      >
        <div className="segmented" role="radiogroup" aria-label="Тип счёта">
          <button type="button" role="radio" aria-checked={!d.savings} className="seg" onClick={() => set({ savings: false })}>Счёт</button>
          <button type="button" role="radio" aria-checked={d.savings} className="seg seg-transfer" onClick={() => set({ savings: true })}>Копилка</button>
        </div>
        <p className="muted small">
          {d.savings ? 'Отложенные деньги: не входят в «свободные», пополняются переводом.' : 'Кошелёк, карта, наличные — то, с чего вы тратите.'}
        </p>
        <label className="field">
          <span className="label">Название</span>
          <input className="input" autoFocus={!d.id} required maxLength={40} value={d.name} onChange={e => set({ name: e.target.value })} placeholder={d.savings ? 'Например, «Отпуск»' : 'Например, «Карта» или «Наличные $»'} />
        </label>
        <label className="field">
          <span className="label">Валюта</span>
          <select className="input" value={d.currency} onChange={e => set({ currency: e.target.value })} disabled={used}>
            {data.currencies.map(c => <option key={c.code} value={c.code}>{`${c.symbol} — ${c.name}`}</option>)}
          </select>
          {used && <span className="muted small">По счёту уже есть операции, валюту не поменять.</span>}
        </label>
        <label className="field">
          <span className="label">Начальный остаток</span>
          <span className="input-suffix">
            <input className="input" inputMode="decimal" value={d.initial} onChange={e => set({ initial: e.target.value.replace(/[^\d.,\s−-]/g, '') })} placeholder="0" />
            <span>{symbolOf(data, d.currency)}</span>
          </span>
        </label>
        {d.savings
          ? (
              <label className="field">
                <span className="label">Цель (необязательно)</span>
                <span className="input-suffix">
                  <input className="input" inputMode="decimal" value={d.target} onChange={e => set({ target: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="Сколько хотите накопить" />
                  <span>{symbolOf(data, d.currency)}</span>
                </span>
              </label>
            )
          : (
              <label className="check">
                <input type="checkbox" checked={d.isDefault} onChange={e => set({ isDefault: e.target.checked })} />
                <span>Тратить с этого счёта по умолчанию</span>
              </label>
            )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          {d.id && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirm(used ? 'Удалить счёт вместе со всеми его операциями?' : 'Удалить счёт?')) {
                  store.deleteAccount(d.id!)
                  onClose()
                }
              }}
            >
              Удалить
            </button>
          )}
          <button type="submit" className="btn btn-primary">Сохранить</button>
        </div>
      </form>
    </Sheet>
  )
}

export function AccountsPage({ store, view, setView, newTx }: PageProps) {
  const { data } = store
  const [draft, setDraft] = useState<AccountDraft | null>(null)
  const regular = data.accounts.filter(a => !a.savings)
  const savings = data.accounts.filter(a => a.savings)
  const fmt = (n: number) => money(data, n, view)
  const toInput = (n: number) => (n ? String(n).replace('.', ',') : '')

  const create = (isSavings: boolean) => setDraft({ name: '', currency: data.mainCurrency, savings: isSavings, target: '', initial: '', isDefault: !isSavings && !regular.length })
  const edit = (a: Account) => setDraft({ id: a.id, name: a.name, currency: a.currency, savings: a.savings, target: toInput(a.target), initial: toInput(a.initial), isDefault: a.id === data.defaultAccountId })
  const defaultFrom = (cur: string) => (regular.find(a => a.id === data.defaultAccountId) ?? regular.find(a => a.currency === cur) ?? regular[0])?.id

  return (
    <>
      <section className="hero card">
        <div className="hero-top">
          <p className="muted small">Всего денег</p>
          <ViewSwitch data={data} view={view} setView={setView} />
        </div>
        <p className="hero-value">{fmt(totalIn(data, view))}</p>
        <div className="hero-split">
          <span>
            <span className="muted small">Свободные</span>
            <strong>{fmt(totalIn(data, view, a => !a.savings))}</strong>
          </span>
          <span className="hero-jar">
            <span className="small">Отложено</span>
            <strong>{fmt(totalIn(data, view, a => a.savings))}</strong>
          </span>
        </div>
      </section>

      <section>
        <h2 className="section-title row-between">
          Счета
          <button type="button" className="link-btn" onClick={() => create(false)}>+ Счёт</button>
        </h2>
        {!regular.length && <p className="empty">Добавьте счёт, с которого тратите: карта, наличные…</p>}
        <div className="acc-list">
          {regular.map((a) => {
            const b = balance(data, a.id)
            return (
              <article key={a.id} className="card pad acc-row">
                <button type="button" className="acc-edit" onClick={() => edit(a)} aria-label={`Изменить счёт ${a.name}`}>
                  <span className="acc-name">
                    {a.name}
                    {a.id === data.defaultAccountId && <span className="acc-star" title="Счёт по умолчанию">★</span>}
                  </span>
                  <span className="muted small">{data.currencies.find(c => c.code === a.currency)?.name}</span>
                </button>
                <div className="acc-bal">
                  <strong className={b < 0 ? 'neg' : ''}>{money(data, b, a.currency)}</strong>
                  {a.currency !== view && <span className="muted small">≈ {fmt(convert(data, b, a.currency, view))}</span>}
                </div>
                <div className="jar-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => newTx({ kind: 'expense', accountId: a.id })}>Потратить</button>
                  <button type="button" className="btn btn-ghost" disabled={data.accounts.length < 2} onClick={() => newTx({ kind: 'transfer', accountId: a.id })}>Перевести</button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="section-title row-between">
          Копилки
          <button type="button" className="link-btn" onClick={() => create(true)}>+ Копилка</button>
        </h2>
        {!savings.length && <p className="empty">Создайте копилку: «Подушка», «Отпуск», «Ремонт»…</p>}
        <div className="jars">
          {savings.map((j) => {
            const bal = balance(data, j.id)
            const from = defaultFrom(j.currency)
            return (
              <article key={j.id} className="card pad jar">
                <header className="row-between">
                  <button type="button" className="jar-name" onClick={() => edit(j)}>{j.name}</button>
                  <span className="acc-bal">
                    <strong className="jar-bal">{money(data, bal, j.currency)}</strong>
                    {j.currency !== view && <span className="muted small">≈ {fmt(convert(data, bal, j.currency, view))}</span>}
                  </span>
                </header>
                {j.target > 0 && (
                  <>
                    <Progress value={bal} max={j.target} />
                    <p className="muted small">
                      {bal >= j.target
                        ? 'Цель достигнута 🎉'
                        : `Осталось ${money(data, j.target - bal, j.currency)} из ${money(data, j.target, j.currency)} · ${Math.floor((bal / j.target) * 100)}%`}
                    </p>
                  </>
                )}
                <div className="jar-actions">
                  <button type="button" className="btn btn-saving" disabled={!from} onClick={() => newTx({ kind: 'transfer', accountId: from, toAccountId: j.id })}>Отложить</button>
                  <button type="button" className="btn btn-ghost" disabled={bal <= 0 || !from} onClick={() => newTx({ kind: 'transfer', accountId: j.id, toAccountId: from })}>Забрать</button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {draft && <AccountSheet store={store} draft={draft} onClose={() => setDraft(null)} />}
    </>
  )
}

// ---------- Настройки ----------

interface CurrencyDraft { old?: string, code: string, symbol: string, name: string, rate: string }

function CurrencySheet({ store, draft, onClose }: { store: Store, draft: CurrencyDraft, onClose: () => void }) {
  const { data } = store
  const [d, setD] = useState(draft)
  const [error, setError] = useState('')
  const isUSD = d.old === 'USD'
  const usedBy = d.old ? data.accounts.filter(a => a.currency === d.old) : []
  const rate = Number(d.rate.replace(/\s/g, '').replace(',', '.'))
  const set = (patch: Partial<CurrencyDraft>) => {
    setD({ ...d, ...patch })
    setError('')
  }

  return (
    <Sheet title={d.old ? 'Валюта' : 'Новая валюта'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const code = d.code.trim().toUpperCase()
          if (!code)
            return setError('Введите код валюты')
          if (code !== d.old && data.currencies.some(c => c.code === code))
            return setError('Такая валюта уже есть')
          if (!isUSD && !(rate > 0))
            return setError('Введите курс больше нуля')
          const c: Currency = { code, symbol: d.symbol.trim() || code, name: d.name.trim() || code, rate: isUSD ? 1 : rate }
          store.saveCurrency(c, d.old)
          onClose()
        }}
      >
        <div className="row2 row2-even">
          <label className="field">
            <span className="label">Знак</span>
            <input className="input" required maxLength={5} value={d.symbol} onChange={e => set({ symbol: e.target.value })} placeholder="руб." autoFocus={!d.old} />
          </label>
          <label className="field">
            <span className="label">Код</span>
            <input className="input" required maxLength={6} value={d.code} onChange={e => set({ code: e.target.value.toUpperCase().replace(/\s/g, '') })} placeholder="PRB" disabled={isUSD} />
          </label>
        </div>
        <label className="field">
          <span className="label">Название</span>
          <input className="input" maxLength={40} value={d.name} onChange={e => set({ name: e.target.value })} placeholder="Например, «Рубль ПМР»" />
        </label>
        {isUSD
          ? <p className="muted small">Доллар — опорная валюта: курсы остальных задаются относительно него.</p>
          : (
              <label className="field">
                <span className="label">Курс: сколько дают за 1 $</span>
                <span className="input-suffix">
                  <input className="input" inputMode="decimal" required value={d.rate} onChange={e => set({ rate: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="16,1" />
                  <span>{d.symbol || d.code || '?'}</span>
                </span>
                {rate > 0 && (
                  <span className="muted small">
                    1
                    {' '}
                    {d.symbol || d.code}
                    {' '}
                    ={' '}
                    {formatRate(1 / rate)}
                    {' '}
                    $
                  </span>
                )}
              </label>
            )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          {d.old && !isUSD && (
            <button
              type="button"
              className="btn btn-danger"
              disabled={usedBy.length > 0 || data.mainCurrency === d.old}
              title={usedBy.length ? 'Валюта используется в счетах' : undefined}
              onClick={() => {
                if (confirm('Удалить валюту?')) {
                  store.deleteCurrency(d.old!)
                  onClose()
                }
              }}
            >
              Удалить
            </button>
          )}
          <button type="submit" className="btn btn-primary">Сохранить</button>
        </div>
        {d.old && (usedBy.length > 0 || data.mainCurrency === d.old) && !isUSD && (
          <p className="muted small">
            Удалить нельзя:
            {' '}
            {data.mainCurrency === d.old ? 'это основная валюта' : `используется в счетах: ${usedBy.map(a => a.name).join(', ')}`}
          </p>
        )}
      </form>
    </Sheet>
  )
}

function CategoryEditor({ store, kind, title }: { store: Store, kind: 'expense' | 'income', title: string }) {
  const [value, setValue] = useState('')
  const list = store.data.categories[kind]
  const add = () => {
    const v = value.trim()
    if (!v || list.includes(v))
      return
    store.update(d => ({ ...d, categories: { ...d.categories, [kind]: [...d.categories[kind], v] } }))
    setValue('')
  }
  return (
    <section className="card pad">
      <h2 className="section-title">{title}</h2>
      <div className="chips">
        {list.map(c => (
          <span key={c} className="chip chip-static">
            {c}
            <button
              type="button"
              className="chip-x"
              aria-label={`Удалить категорию ${c}`}
              disabled={list.length <= 1}
              onClick={() => store.update(d => ({ ...d, categories: { ...d.categories, [kind]: d.categories[kind].filter(x => x !== c) } }))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input className="input" value={value} onChange={e => setValue(e.target.value)} placeholder="Новая категория" maxLength={30} aria-label={`Новая категория: ${title}`} />
        <button type="submit" className="btn btn-ghost">Добавить</button>
      </form>
    </section>
  )
}

export function SettingsPage({ store, setView }: PageProps) {
  const { data } = store
  const install = useInstall()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [cur, setCur] = useState<CurrencyDraft | null>(null)

  const exportData = async () => {
    const json = JSON.stringify(data, null, 2)
    const name = `kopilka-${todayISO()}.json`
    const file = new File([json], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        return
      }
      catch (e) {
        if ((e as Error).name === 'AbortError')
          return
      }
    }
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importData = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f)
      return
    try {
      const next = parseData(JSON.parse(await f.text()))
      if (!confirm(`Заменить текущие данные? В файле ${next.txs.length} операций и ${next.accounts.length} счетов.`))
        return
      store.replace(next)
      setMsg('Данные загружены')
    }
    catch (err) {
      setMsg(`Не получилось: ${(err as Error).message}`)
    }
  }

  return (
    <>
      {!install.installed && (
        <section className="card pad install">
          <span className="install-icon"><IconPhone /></span>
          <div>
            <h2 className="section-title">Установить на рабочий стол</h2>
            {install.canPrompt
              ? <button type="button" className="btn btn-primary" onClick={install.prompt}>Установить приложение</button>
              : install.isIOS
                ? (
                    <p className="muted">
                      В Safari нажмите
                      {' '}
                      <IconShare />
                      {' '}
                      «Поделиться», затем «На экран „Домой“».
                    </p>
                  )
                : <p className="muted">Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».</p>}
          </div>
        </section>
      )}

      <section className="card pad">
        <label className="field">
          <span className="section-title">Основная валюта</span>
          <select
            className="input"
            value={data.mainCurrency}
            onChange={(e) => {
              const code = e.target.value
              store.update(d => ({ ...d, mainCurrency: code }))
              setView(code)
            }}
          >
            {data.currencies.map(c => <option key={c.code} value={c.code}>{`${c.symbol} — ${c.name}`}</option>)}
          </select>
          <span className="muted small">В ней считаются итоги и графики. Новые счета создаются в ней.</span>
        </label>
      </section>

      <section className="card pad">
        <h2 className="section-title row-between">
          Валюты и курсы
          <button type="button" className="link-btn" onClick={() => setCur({ code: '', symbol: '', name: '', rate: '' })}>+ Валюта</button>
        </h2>
        <p className="muted small">Курс — сколько единиц валюты за 1 $. Нажмите на валюту, чтобы поменять курс или знак.</p>
        <ul className="cur-list">
          {data.currencies.map(c => (
            <li key={c.code}>
              <button
                type="button"
                className="cur-row"
                onClick={() => setCur({ old: c.code, code: c.code, symbol: c.symbol, name: c.name, rate: String(c.rate).replace('.', ',') })}
              >
                <span className="cur-sym">{c.symbol}</span>
                <span className="cur-main">
                  <span>{c.name}</span>
                  <span className="muted small">
                    {c.code}
                    {c.code === data.mainCurrency && ' · основная'}
                  </span>
                </span>
                <span className="cur-rate">
                  {c.code === 'USD' ? 'опорная' : `1 $ = ${formatRate(c.rate)} ${c.symbol}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <CategoryEditor store={store} kind="expense" title="Категории расходов" />
      <CategoryEditor store={store} kind="income" title="Категории доходов" />

      <section className="card pad">
        <h2 className="section-title">Данные</h2>
        <p className="muted small">
          Всё хранится только в этом браузере, на сервер ничего не отправляется.
          Чтобы перенести данные на другое устройство или сделать резервную копию — сохраните файл и загрузите его там.
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-ghost" onClick={exportData}>
            <IconDownload />
            {' '}
            Сохранить копию
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            <IconUpload />
            {' '}
            Загрузить из файла
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} />
        </div>
        {msg && <p className="small" role="status">{msg}</p>}
        <button
          type="button"
          className="btn btn-danger wide"
          onClick={() => {
            if (confirm('Удалить все операции, счета и валюты? Это нельзя отменить.'))
              store.reset()
          }}
        >
          <IconTrash />
          {' '}
          Стереть все данные
        </button>
      </section>

      {cur && <CurrencySheet store={store} draft={cur} onClose={() => setCur(null)} />}
    </>
  )
}
