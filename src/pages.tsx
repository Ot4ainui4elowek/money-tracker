import type { ChangeEvent } from 'react'
import type { Kind, Store, Tx } from './store'
import { useMemo, useRef, useState } from 'react'
import { Donut, MonthBars, Progress } from './components/Charts'
import { IconArrowDown, IconArrowUp, IconChevronLeft, IconChevronRight, IconDownload, IconPhone, IconShare, IconTrash, IconUpload } from './components/Icons'
import { Sheet } from './components/Sheet'
import { TxList } from './components/TxList'
import { CURRENCIES, money, monthTitle } from './format'
import { useInstall } from './hooks'
import { byCategory, freeBalance, jarBalance, monthKey, parseData, shiftMonth, sortTxs, sumBy, todayISO, uid } from './store'

export interface PageProps {
  store: Store
  month: string
  setMonth: (m: string) => void
  openTx: (t: Tx) => void
  newTx: (opts: { kind?: Kind, jarId?: string, withdraw?: boolean }) => void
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

// ---------- Обзор ----------

export function HomePage({ store, month, setMonth, openTx, newTx }: PageProps) {
  const { data } = store
  const cur = data.currency
  const monthTxs = useMemo(() => data.txs.filter(t => monthKey(t.date) === month), [data.txs, month])
  const income = sumBy(monthTxs, 'income')
  const expense = sumBy(monthTxs, 'expense')
  const saved = sumBy(monthTxs, 'saving')
  const free = freeBalance(data.txs)
  const savedTotal = sumBy(data.txs, 'saving')
  const cats = byCategory(monthTxs, 'expense')
  const recent = sortTxs(monthTxs).slice(0, 6)

  const bars = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5)
    const txs = data.txs.filter(t => monthKey(t.date) === m)
    return { month: m, income: sumBy(txs, 'income'), expense: sumBy(txs, 'expense') }
  }), [data.txs, month])

  return (
    <>
      <section className="hero card">
        <div>
          <p className="muted small">Свободные деньги</p>
          <p className={`hero-value ${free < 0 ? 'neg' : ''}`} aria-live="polite">{money(free, cur)}</p>
        </div>
        <button type="button" className="hero-jar" onClick={() => location.hash = '/savings'}>
          <span className="muted small">Отложено</span>
          <strong>{money(savedTotal, cur)}</strong>
        </button>
      </section>

      <MonthSwitch month={month} setMonth={setMonth} />

      <section className="stats">
        <button type="button" className="stat card stat-income" onClick={() => newTx({ kind: 'income' })}>
          <span className="stat-icon"><IconArrowDown /></span>
          <span className="muted small">Доходы</span>
          <strong>{money(income, cur)}</strong>
        </button>
        <button type="button" className="stat card stat-expense" onClick={() => newTx({ kind: 'expense' })}>
          <span className="stat-icon"><IconArrowUp /></span>
          <span className="muted small">Расходы</span>
          <strong>{money(expense, cur)}</strong>
        </button>
        <button type="button" className="stat card stat-saving" onClick={() => newTx({ kind: 'saving' })}>
          <span className="stat-icon">◎</span>
          <span className="muted small">Отложено</span>
          <strong>{money(saved, cur, saved < 0)}</strong>
        </button>
      </section>

      <div className="grid2">
        <section className="card pad">
          <h2 className="section-title">Куда ушли деньги</h2>
          {cats.length
            ? <Donut items={cats} total={expense} currency={cur} />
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
        <TxList txs={recent} data={data} onOpen={openTx} empty="Добавьте первую операцию кнопкой «+»" />
      </section>
    </>
  )
}

// ---------- История ----------

const FILTERS: { id: Kind | 'all', label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'expense', label: 'Расходы' },
  { id: 'income', label: 'Доходы' },
  { id: 'saving', label: 'Отложенное' },
]

export function HistoryPage({ store, month, setMonth, openTx }: PageProps) {
  const { data } = store
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  const txs = useMemo(() => sortTxs(data.txs.filter((t) => {
    if (monthKey(t.date) !== month && !q)
      return false
    if (filter !== 'all' && t.kind !== filter)
      return false
    if (!q)
      return true
    const jar = t.kind === 'saving' ? data.jars.find(j => j.id === t.category)?.name ?? '' : ''
    return `${t.category} ${jar} ${t.note} ${t.amount}`.toLowerCase().includes(q)
  })), [data, month, filter, q])

  return (
    <>
      {!q && <MonthSwitch month={month} setMonth={setMonth} />}
      <input className="input search" type="search" placeholder="Поиск по всем месяцам" value={query} onChange={e => setQuery(e.target.value)} aria-label="Поиск операций" />
      <div className="chips scroll-x" role="radiogroup" aria-label="Фильтр">
        {FILTERS.map(f => (
          <button key={f.id} type="button" role="radio" className="chip" aria-checked={filter === f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      <TxList txs={txs} data={data} onOpen={openTx} empty={q ? 'Ничего не нашлось' : 'В этом месяце операций нет'} />
    </>
  )
}

// ---------- Копилки ----------

export function SavingsPage({ store, newTx }: PageProps) {
  const { data } = store
  const cur = data.currency
  const [editing, setEditing] = useState<{ id?: string, name: string, target: string } | null>(null)
  const total = sumBy(data.txs, 'saving')

  const saveJar = () => {
    if (!editing)
      return
    const name = editing.name.trim()
    if (!name)
      return
    const target = Number(editing.target.replace(/\s/g, '').replace(',', '.')) || 0
    store.saveJar({ id: editing.id ?? uid(), name, target: Math.max(0, target) })
    setEditing(null)
  }

  return (
    <>
      <section className="hero card">
        <div>
          <p className="muted small">Всего отложено</p>
          <p className="hero-value">{money(total, cur)}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({ name: '', target: '' })}>Новая копилка</button>
      </section>

      {!data.jars.length && <p className="empty">Создайте копилку: «Отпуск», «Подушка», «Ремонт»…</p>}

      <div className="jars">
        {data.jars.map((j) => {
          const bal = jarBalance(data.txs, j.id)
          return (
            <article key={j.id} className="card pad jar">
              <header className="row-between">
                <button type="button" className="jar-name" onClick={() => setEditing({ id: j.id, name: j.name, target: j.target ? String(j.target) : '' })}>{j.name}</button>
                <strong className="jar-bal">{money(bal, cur)}</strong>
              </header>
              {j.target > 0 && (
                <>
                  <Progress value={bal} max={j.target} />
                  <p className="muted small">
                    {bal >= j.target
                      ? 'Цель достигнута 🎉'
                      : `Осталось ${money(j.target - bal, cur)} из ${money(j.target, cur)} · ${Math.floor((bal / j.target) * 100)}%`}
                  </p>
                </>
              )}
              <div className="jar-actions">
                <button type="button" className="btn btn-saving" onClick={() => newTx({ kind: 'saving', jarId: j.id })}>Отложить</button>
                <button type="button" className="btn btn-ghost" disabled={bal <= 0} onClick={() => newTx({ kind: 'saving', jarId: j.id, withdraw: true })}>Забрать</button>
              </div>
            </article>
          )
        })}
      </div>

      {editing && (
        <Sheet title={editing.id ? 'Копилка' : 'Новая копилка'} onClose={() => setEditing(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              saveJar()
            }}
          >
            <label className="field">
              <span className="label">Название</span>
              <input className="input" autoFocus required maxLength={40} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Например, «Отпуск»" />
            </label>
            <label className="field">
              <span className="label">Цель (необязательно)</span>
              <input className="input" inputMode="decimal" value={editing.target} onChange={e => setEditing({ ...editing, target: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="Сколько хотите накопить" />
            </label>
            <div className="form-actions">
              {editing.id && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    if (confirm('Удалить копилку вместе с её операциями? Свободные деньги пересчитаются.')) {
                      store.deleteJar(editing.id!)
                      setEditing(null)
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
      )}
    </>
  )
}

// ---------- Настройки ----------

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

export function SettingsPage({ store }: PageProps) {
  const { data } = store
  const install = useInstall()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')

  const exportData = async () => {
    const json = JSON.stringify(data, null, 2)
    const name = `kopilka-${todayISO()}.json`
    const file = new File([json], name, { type: 'application/json' })
    // На телефоне — «Поделиться» (сохранить в файлы, отправить себе), иначе обычное скачивание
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
      if (!confirm(`Заменить текущие данные? В файле ${next.txs.length} операций и ${next.jars.length} копилок.`))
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
          <span className="section-title">Валюта</span>
          <select className="input" value={data.currency} onChange={e => store.update(d => ({ ...d, currency: e.target.value }))}>
            {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </label>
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
            if (confirm('Удалить все операции и копилки? Это нельзя отменить.'))
              store.reset()
          }}
        >
          <IconTrash />
          {' '}
          Стереть все данные
        </button>
      </section>

      <p className="muted small center">
        Операций:
        {' '}
        {data.txs.length}
      </p>
    </>
  )
}
