import type { PageProps } from './shared'
import { useMemo, useState } from 'react'
import { Donut, MonthBars } from '../components/Charts'
import { IconArrowDown, IconArrowUp, IconSavings, IconStar } from '../components/Icons'
import { TxList } from '../components/TxList'
import { categoryColor, colorFor, money } from '../format'
import { balance, byCategory, isRecount, convert, monthKey, savedIn, shiftMonth, sortTxs, sumKind, todayISO, totalIn } from '../store'
import { RecountSheet } from '../components/RecountSheet'
import { Card, cardPad, Check, cn, Empty, LinkButton, SectionTitle } from '../ui'
import { MonthSwitch, ViewSwitch } from './shared'

const RECOUNT_KEY = 'money-tracker:with-recount'

const statTone = {
  income: 'bg-income/10 text-income',
  expense: 'bg-expense/10 text-expense',
  saving: 'bg-saving/10 text-saving',
}

export default function HomePage({ store, month, setMonth, view, setView, openTx, newTx }: PageProps) {
  const { data } = store
  const fmt = (n: number, signed = false) => money(data, n, view, signed)
  const [recount, setRecount] = useState(false)

  // Пересчёт можно исключить из итогов и графиков (выбор запоминается на устройстве)
  const [withRecount, setWithRecount] = useState(() => localStorage.getItem(RECOUNT_KEY) !== 'off')
  const hasRecount = useMemo(() => data.txs.some(isRecount), [data.txs])
  const countable = useMemo(() => (withRecount ? data.txs : data.txs.filter(t => !isRecount(t))), [data.txs, withRecount])
  const monthAll = useMemo(() => data.txs.filter(t => monthKey(t.date) === month), [data.txs, month])
  const monthTxs = useMemo(() => countable.filter(t => monthKey(t.date) === month), [countable, month])
  const s = useMemo(() => {
    const income = sumKind(data, monthTxs, 'income', view)
    const expense = sumKind(data, monthTxs, 'expense', view)
    // Цвета на кольце не повторяются: совпавший цвет заменяем первым свободным из палитры
    const used = new Set<string>()
    const cats = byCategory(data, monthTxs, 'expense', view).map((c, i) => {
      let color = categoryColor(data, c.key)
      for (let k = 0; used.has(color) && k < 12; k++) color = colorFor(c.key, i + k)
      used.add(color)
      return { ...c, color }
    })
    return {
      income,
      expense,
      saved: savedIn(data, monthTxs, view),
      free: totalIn(data, view, a => !a.savings),
      stash: totalIn(data, view, a => a.savings),
      cats,
      recent: sortTxs(monthAll).slice(0, 6),
    }
  }, [data, monthTxs, monthAll, view])

  // Темп месяца: средний расход в день, прогноз до конца месяца, сравнение с прошлым месяцем на тот же день
  const pace = useMemo(() => {
    const today = todayISO()
    const [y, m] = month.split('-').map(Number)
    const days = new Date(y, m, 0).getDate()
    const current = month === monthKey(today)
    const future = month > monthKey(today)
    const passed = future ? 0 : current ? Number(today.slice(8, 10)) : days
    const prev = shiftMonth(month, -1)
    const prevTxs = countable.filter(t => monthKey(t.date) === prev && (!current || Number(t.date.slice(8, 10)) <= passed))
    const prevExpense = sumKind(data, prevTxs, 'expense', view)
    return {
      current,
      perDay: passed ? s.expense / passed : 0,
      forecast: current && passed ? (s.expense / passed) * days : 0,
      change: prevExpense > 0 ? (s.expense - prevExpense) / prevExpense : null,
      sameDay: current,
    }
  }, [data, countable, month, view, s.expense])

  const bars = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5)
    const txs = countable.filter(t => monthKey(t.date) === m)
    return { month: m, income: sumKind(data, txs, 'income', view), expense: sumKind(data, txs, 'expense', view) }
  }), [data, countable, month, view])

  const stats = [
    { key: 'income', label: 'Доходы', value: fmt(s.income), icon: <IconArrowDown />, onClick: () => newTx({ kind: 'income' }) },
    { key: 'expense', label: 'Расходы', value: fmt(s.expense), icon: <IconArrowUp />, onClick: () => newTx({ kind: 'expense' }) },
    { key: 'saving', label: 'Отложено', value: fmt(s.saved, s.saved < 0), icon: <IconSavings size={18} />, onClick: () => newTx({ kind: 'transfer' }) },
  ] as const

  return (
    <>

      {data.accounts.length > 0 && (
        <section>
          <SectionTitle
            action={(
              <span className="flex gap-3">
                <LinkButton onClick={() => setRecount(true)}>Пересчитать</LinkButton>
                <a href="#/accounts" className="flex h-8 items-center px-1 text-sm font-medium underline decoration-line underline-offset-4">Все</a>
              </span>
            )}
          >
            <span className="flex items-baseline gap-2">
              Счета
              <span className="text-sm font-normal text-muted tabular-nums">{fmt(s.free + s.stash)}</span>
            </span>
          </SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:-mx-6 md:px-6">
            {data.accounts.map((a) => {
              const b = balance(data, a.id)
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => newTx({ kind: 'expense', accountId: a.savings ? undefined : a.id })}
                  className="flex w-40 shrink-0 flex-col items-start gap-0.5 rounded-lg border border-line bg-surface p-3.5 text-left transition active:scale-98"
                >
                  <span className="flex max-w-full items-center gap-1.5 truncate text-sm font-medium">
                    {a.savings && <IconSavings />}
                    <span className="truncate">{a.name}</span>
                    {a.id === data.defaultAccountId && <IconStar />}
                  </span>
                  <strong className={cn('text-lg font-semibold tabular-nums', b < 0 ? 'text-expense' : a.savings && 'text-saving')}>{money(data, b, a.currency)}</strong>
                  {a.currency !== view && <span className="text-xs text-muted tabular-nums">≈ {fmt(convert(data, b, a.currency, view))}</span>}
                </button>
              )
            })}
          </div>
        </section>
      )}

      <MonthSwitch month={month} setMonth={setMonth} />
      {hasRecount && (
        <div className="-my-3">
          <Check
            checked={withRecount}
            onChange={(v) => {
              setWithRecount(v)
              localStorage.setItem(RECOUNT_KEY, v ? 'on' : 'off')
            }}
          >
            Учитывать пересчёт в итогах и графиках
          </Check>
        </div>
      )}

      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">Итог месяца</p>
          <ViewSwitch data={data} view={view} setView={setView} />
        </div>
        <p className={cn('text-3xl font-semibold tracking-tight tabular-nums transition-colors', s.income - s.expense < 0 ? 'text-expense' : s.income - s.expense > 0 && 'text-income')} aria-live="polite">
          {fmt(s.income - s.expense, true)}
        </p>
        <p className="-mt-3 text-sm text-muted">доходы минус расходы</p>
        <dl className="flex flex-col text-sm">
          <div className="flex items-baseline justify-between gap-3 border-t border-line py-2.5">
            <dt className="text-muted">Тратите в среднем в день</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">{fmt(Math.round(pace.perDay))}</dd>
          </div>
          {pace.current && (
            <div className="flex items-baseline justify-between gap-3 border-t border-line py-2.5">
              <dt className="text-muted">Расходы к концу месяца, если так же</dt>
              <dd className="font-semibold whitespace-nowrap tabular-nums">{`≈\u00A0${fmt(Math.round(pace.forecast))}`}</dd>
            </div>
          )}
          {pace.change !== null && (
            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2.5">
              <dt className="text-muted">{pace.sameDay ? 'Расходы к прошлому месяцу на это число' : 'Расходы к прошлому месяцу'}</dt>
              <dd className={cn('font-semibold whitespace-nowrap tabular-nums', pace.change > 0 ? 'text-expense' : 'text-income')}>
                {`${pace.change > 0 ? '+' : '−'}${Math.abs(Math.round(pace.change * 100))}%`}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="grid grid-cols-3 gap-2">
        {stats.map(st => (
          <button key={st.key} type="button" onClick={st.onClick} className="flex min-w-0 flex-col items-start gap-0.5 rounded-lg border border-line bg-surface p-3 text-left transition active:scale-98">
            <span className={cn('mb-1.5 grid size-8 place-items-center rounded-sm', statTone[st.key])}>{st.icon}</span>
            <span className="text-xs text-muted">{st.label}</span>
            <strong className="text-sm font-semibold break-words tabular-nums sm:text-base">{st.value}</strong>
          </button>
        ))}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className={cardPad}>
          <SectionTitle>Куда ушли деньги</SectionTitle>
          {s.cats.length ? <Donut items={s.cats} total={s.expense} fmt={fmt} /> : <Empty>В этом месяце расходов нет</Empty>}
        </Card>
        <Card className={cardPad}>
          <SectionTitle
            action={(
              <span className="flex gap-3 text-xs font-normal text-muted">
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-income" />доходы</span>
                <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-expense" />расходы</span>
              </span>
            )}
          >
            За полгода
          </SectionTitle>
          <MonthBars months={bars} current={month} onPick={setMonth} />
          {s.income > 0 && (
            <p className="mt-3 text-sm text-muted">
              Отложено
              {' '}
              <strong className="font-semibold text-saving">{Math.max(0, Math.round((s.saved / s.income) * 100))}%</strong>
              {' '}
              дохода за месяц
            </p>
          )}
        </Card>
      </div>

      <section>
        <SectionTitle action={monthAll.length > s.recent.length ? <a href="#/history" className="text-sm font-medium underline decoration-line underline-offset-4">Все</a> : undefined}>
          Последние операции
        </SectionTitle>
        <TxList txs={s.recent} data={data} view={view} onOpen={openTx} empty="Добавьте первую операцию кнопкой «+»" />
      </section>

      {recount && <RecountSheet store={store} view={view} onClose={() => setRecount(false)} />}
    </>
  )
}
