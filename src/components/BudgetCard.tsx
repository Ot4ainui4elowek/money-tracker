import type { ReactNode } from 'react'
import type { Data, Tx } from '../store'
import { BUCKET_LABEL, budgetReport, sharesText } from '../budget'
import { money } from '../format'
import { monthKey, savedIn, todayISO } from '../store'
import { Card, cardPad, cn, SectionTitle } from '../ui'
import { Progress } from './Charts'

const linkCls = 'flex h-8 items-center px-1 text-sm font-medium underline decoration-line underline-offset-4'

function Line({ title, value, bar, note, bad }: { title: ReactNode, value: string, bar: ReactNode, note: string, bad?: boolean }) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-right tabular-nums">{value}</span>
      </div>
      {bar}
      <p className={cn('text-xs tabular-nums', bad ? 'text-expense' : 'text-muted')}>{note}</p>
    </li>
  )
}

/** План месяца на обзоре: сколько ещё можно потратить и как идут три части. txs — операции месяца в статистике. */
export function BudgetCard({ data, txs, month, view }: { data: Data, txs: Tx[], month: string, view: string }) {
  const today = todayISO()
  const current = month === monthKey(today)
  const r = budgetReport(data, txs, month, view)
  const settings = <a href="#/settings/budget" className={linkCls}>{r ? 'Изменить' : 'Настроить'}</a>

  if (!r) {
    // выключили сами или смотрят старый месяц — не напоминаем
    if (!current || data.budgets.length > 0)
      return null
    return (
      <Card className={cardPad}>
        <SectionTitle action={settings}>План месяца</SectionTitle>
        <p className="text-sm text-muted">Разделите доход на обязательное, желания и отложенное, например 50 / 30 / 20, и здесь будет видно, сколько ещё можно потратить.</p>
      </Card>
    )
  }

  const fmt = (n: number) => money(data, Math.round(n), view)
  const pct = (n: number) => `${Math.round((n / r.base) * 100)}%`
  const [y, m] = month.split('-').map(Number)
  const daysLeft = new Date(y, m, 0).getDate() - Number(today.slice(8, 10)) + 1
  const over = Math.round(r.left) < 0
  const moved = savedIn(data, txs, view)

  return (
    <Card className={cn(cardPad, 'animate-enter')}>
      <SectionTitle action={settings}>
        <span className="flex items-baseline gap-2">
          План месяца
          <span className="text-sm font-normal text-muted tabular-nums">{sharesText(r.plan)}</span>
        </span>
      </SectionTitle>
      {r.base <= 0
        ? <p className="text-sm text-muted">В этом месяце ещё нет дохода. Запишите его или укажите ожидаемый доход в плане.</p>
        : (
            <div className="flex flex-col gap-5">
              <div>
                <p className="text-sm text-muted">{over ? 'Потрачено сверх плана' : current ? 'Можно потратить ещё' : 'Осталось сверх плана'}</p>
                <p className={cn('text-2xl font-semibold tracking-tight tabular-nums', over && 'text-expense')} aria-live="polite">{fmt(Math.abs(r.left))}</p>
                <p className="text-sm text-muted tabular-nums">
                  {[current && !over && `≈ ${fmt(r.left / daysLeft)} в день`, `${r.expected ? 'от ожидаемого дохода' : 'от дохода'} ${fmt(r.base)}`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <ul className="flex flex-col gap-4">
                {(['need', 'want'] as const).map((b) => {
                  const left = Math.round(r.limit[b] - r.spent[b])
                  return (
                    <Line
                      key={b}
                      title={<a href={`#/analytics/${b}`} className="underline decoration-line underline-offset-4">{BUCKET_LABEL[b]}</a>}
                      value={`${fmt(r.spent[b])} из ${fmt(r.limit[b])}`}
                      bar={<Progress label={BUCKET_LABEL[b]} value={r.spent[b]} max={r.limit[b]} tone={left < 0 ? 'expense' : 'fg'} />}
                      note={`${pct(r.spent[b])} дохода при плане ${r.plan[b]}% · ${left < 0 ? `перерасход ${fmt(-left)}` : `осталось ${fmt(left)}`}`}
                      bad={left < 0}
                    />
                  )
                })}
                <Line
                  title="Отложить"
                  value={`${fmt(r.rest)} из ${fmt(r.goal)}`}
                  bar={<Progress label="Отложить" value={r.rest} max={r.goal} />}
                  note={[
                    `${current ? 'Сейчас остаётся' : 'Осталось'} ${pct(r.rest)} дохода при плане ${r.plan.save}%`,
                    moved > 0 && `в копилки переведено ${fmt(moved)}`,
                  ].filter(Boolean).join(' · ')}
                  bad={over}
                />
              </ul>
            </div>
          )}
    </Card>
  )
}
