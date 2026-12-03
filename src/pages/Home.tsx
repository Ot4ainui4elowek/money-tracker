import type { CSSProperties } from 'react'
import type { PageProps } from './shared'
import { useMemo, useState } from 'react'
import { Donut } from '../components/Charts'
import { backupDue, markBackup } from '../backup'
import { IconArrowDown, IconArrowUp, IconBell, IconSavings, IconStar } from '../components/Icons'
import { categoryColor, colorFor, colorVar, hasOwnColor, money } from '../format'
import { balance, byCategory, inStats, convert, monthKey, savedIn, shiftMonth, sumKind, todayISO, totalIn } from '../store'
import { RecountSheet } from '../components/RecountSheet'
import { Card, cardPad, cn, Empty, LinkButton, SectionTitle } from '../ui'
import { useSync } from '../sync/engine'
import { MonthSwitch, ViewSwitch } from './shared'

const statTone = {
  income: 'bg-income/10 text-income',
  expense: 'bg-expense/10 text-expense',
  saving: 'bg-saving/10 text-saving',
}

export default function HomePage({ store, month, setMonth, view, setView, newTx }: PageProps) {
  const { data } = store
  const fmt = (n: number, signed = false) => money(data, n, view, signed)
  const [recount, setRecount] = useState(false)

  // «Серые» записи (например, пересчёт без учёта) меняют остатки, но не входят в итоги и графики
  const countable = useMemo(() => data.txs.filter(inStats), [data.txs])
  const monthTxs = useMemo(() => countable.filter(t => monthKey(t.date) === month), [countable, month])
  const s = useMemo(() => {
    const income = sumKind(data, monthTxs, 'income', view)
    const expense = sumKind(data, monthTxs, 'expense', view)
    // Цвета на кольце не повторяются: совпавший цвет заменяем первым свободным из палитры
    const used = new Set<string>()
    const raw = byCategory(data, monthTxs, 'expense', view)
    // цвета, выбранные вручную, заняты заранее: автоматические их не повторяют
    for (const c of raw) {
      if (hasOwnColor(data, c.key))
        used.add(categoryColor(data, c.key))
    }
    const cats = raw.map((c, i) => {
      let color = categoryColor(data, c.key)
      // выбранный вручную цвет не трогаем, автоматический — заменяем при совпадении
      if (!hasOwnColor(data, c.key)) {
        for (let k = 0; used.has(color) && k < 8; k++) color = colorFor(c.key, i + k)
      }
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
    }
  }, [data, monthTxs, view])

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

  const stats = [
    { key: 'income', label: 'Доходы', value: fmt(s.income), icon: <IconArrowDown />, onClick: () => newTx({ kind: 'income' }) },
    { key: 'expense', label: 'Расходы', value: fmt(s.expense), icon: <IconArrowUp />, onClick: () => newTx({ kind: 'expense' }) },
    { key: 'saving', label: 'Отложено', value: fmt(s.saved, s.saved < 0), icon: <IconSavings size={18} />, onClick: () => newTx({ kind: 'transfer' }) },
  ] as const

  return (
    <>
      <BackupReminder store={store} />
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {data.accounts.filter(a => a.look !== 'hidden').map((a) => {
              const b = balance(data, a.id)
              const wide = a.look === 'wide'
              const color = a.color ? colorVar(a.color) : ''
              return (
                <button
                  key={a.id}
                  type="button"
                  // счёт — расход с него, копилка — перевод в неё
                  onClick={() => newTx(a.savings ? { kind: 'transfer', toAccountId: a.id } : { kind: 'expense', accountId: a.id })}
                  style={color ? { '--c': color } as CSSProperties : undefined}
                  className={cn(
                    'flex min-w-0 flex-col items-start gap-0.5 rounded-lg border text-left transition active:scale-98',
                    color ? 'border-(--c)/30 bg-(--c)/10' : 'border-line bg-surface',
                    wide ? 'col-span-full gap-1 p-4' : 'p-3.5',
                  )}
                >
                  <span className={cn('flex max-w-full items-center gap-1.5 font-medium', wide ? 'text-base' : 'text-sm')}>
                    {color && <span className="size-2.5 shrink-0 rounded-full bg-(--c)" aria-hidden="true" />}
                    {a.savings && <IconSavings />}
                    <span className="truncate">{a.name}</span>
                    {a.id === data.defaultAccountId && <IconStar />}
                  </span>
                  <strong className={cn('font-semibold tracking-tight tabular-nums', wide ? 'text-3xl' : 'text-lg', b < 0 ? 'text-expense' : a.savings && !color && 'text-saving')}>{money(data, b, a.currency)}</strong>
                  {a.currency !== view && <span className={cn('text-muted tabular-nums', wide ? 'text-sm' : 'text-xs')}>≈ {fmt(convert(data, b, a.currency, view))}</span>}
                </button>
              )
            })}
          </div>
        </section>
      )}

      <MonthSwitch month={month} setMonth={setMonth} />

      {/* при смене месяца итоги плавно появляются заново */}
      <section key={`hero-${month}`} className="flex animate-enter flex-col gap-4 rounded-lg border border-line bg-surface p-5">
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

      <section key={`stats-${month}`} className="grid animate-enter grid-cols-3 gap-2">
        {stats.map(st => (
          <button key={st.key} type="button" onClick={st.onClick} className="flex min-w-0 flex-col items-start gap-0.5 rounded-lg border border-line bg-surface p-3 text-left transition active:scale-98">
            <span className={cn('mb-1.5 grid size-8 place-items-center rounded-sm', statTone[st.key])}>{st.icon}</span>
            <span className="text-xs text-muted">{st.label}</span>
            <strong className="text-sm font-semibold break-words tabular-nums sm:text-base">{st.value}</strong>
          </button>
        ))}
      </section>

      <Card key={`donut-${month}`} className={cn(cardPad, 'animate-enter')}>
        <SectionTitle>Куда ушли деньги</SectionTitle>
        {s.cats.length ? <Donut items={s.cats} total={s.expense} fmt={fmt} /> : <Empty>В этом месяце расходов нет</Empty>}
      </Card>

      {recount && <RecountSheet store={store} view={view} onClose={() => setRecount(false)} />}
    </>
  )
}

/** Данные только в этом браузере и давно не копировались — мягко напоминаем. */
function BackupReminder({ store }: Pick<PageProps, 'store'>) {
  const sync = useSync()
  const [due, setDue] = useState(() => backupDue(store.data))
  if (!due || sync.phase === 'ready' || sync.phase === 'loading')
    return null
  const canSync = sync.phase !== 'off'
  return (
    <Card role="status" className={cn(cardPad, 'flex animate-enter gap-3')}>
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2"><IconBell /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="font-medium">Сделайте резервную копию</p>
        <p className="text-sm text-muted">
          {canSync
            ? 'Данные хранятся только в этом браузере. Включите синхронизацию или сохраните копию в файл.'
            : 'Данные хранятся только в этом браузере. Сохраните копию в файл — на случай, если приложение удалят.'}
        </p>
        <div className="flex flex-wrap gap-4">
          <a href={canSync ? '#/settings/sync' : '#/settings/data'} className="flex h-8 items-center text-sm font-medium underline decoration-line underline-offset-4">
            {canSync ? 'Включить синхронизацию' : 'Сохранить копию'}
          </a>
          <LinkButton
            onClick={() => {
              markBackup()
              setDue(false)
            }}
          >
            Напомнить через неделю
          </LinkButton>
        </div>
      </div>
    </Card>
  )
}
