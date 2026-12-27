import type { Bucket } from '../budget'
import type { Category, Store } from '../store'
import { useState } from 'react'
import { BUCKET_LABEL, bucketOf, planAt, planUntil, PRESETS, sharesText, withPlan } from '../budget'
import { CategoryIcon } from '../components/CategoryIcon'
import { SavingsSheet } from '../components/SavingsSheet'
import { money, monthTitle, parseAmount, symbolOf } from '../format'
import { categoryPath, monthKey, shiftMonth, todayISO } from '../store'
import { Actions, Button, Card, cardPad, Chip, Chips, cn, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Segmented, Suffix } from '../ui'
import { MonthSwitch } from './shared'

const PARTS = [['need', 'Обязательное'], ['want', 'Желания'], ['save', 'Отложить']] as const

/** Проценты месяца. Каждый месяц помнит свои, поэтому новый план не меняет старые отчёты. */
function PlanForm({ store, month }: { store: Store, month: string }) {
  const { data } = store
  const plan = planAt(data, month)
  const past = month < monthKey(todayISO())
  const [v, setV] = useState({ need: String(plan?.need ?? 50), want: String(plan?.want ?? 30), save: String(plan?.save ?? 20) })
  const [income, setIncome] = useState(plan?.income ? String(plan.income).replace('.', ',') : '')
  // прошлый месяц по умолчанию правим отдельно, чтобы не задеть следующие
  const [scope, setScope] = useState<'from' | 'only'>(past ? 'only' : 'from')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const currency = plan?.currency ?? data.mainCurrency
  const n = (s: string) => (s.trim() ? parseAmount(s) : 0)
  const shares = { need: n(v.need), want: n(v.want), save: n(v.save) }
  const total = Math.round((shares.need + shares.want + shares.save) * 100) / 100
  const base = n(income)
  const until = planUntil(data, month)
  const touch = () => {
    setError('')
    setSaved('')
  }

  return (
    <Card className={cardPad}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (Number.isNaN(total))
            return setError('Проверьте проценты')
          if (total !== 100)
            return setError(total < 100 ? `Распределите ещё ${Math.round((100 - total) * 100) / 100}%, вместе должно быть 100%` : `Уберите ${Math.round((total - 100) * 100) / 100}%, вместе должно быть 100%`)
          if (!(base >= 0))
            return setError('Проверьте ожидаемый доход')
          store.update(d => ({ ...d, budgets: withPlan(d.budgets, month, { ...shares, income: base, currency }, scope === 'only') }))
          setError('')
          setSaved(`План на ${monthTitle(month).toLowerCase()} сохранён`)
        }}
      >
        <Chips role="group" aria-label="Готовые варианты">
          {PRESETS.map(([need, want, save]) => (
            <Chip
              key={`${need}-${want}-${save}`}
              aria-pressed={shares.need === need && shares.want === want && shares.save === save}
              onClick={() => {
                setV({ need: String(need), want: String(want), save: String(save) })
                touch()
              }}
            >
              {`${need} / ${want} / ${save}`}
            </Chip>
          ))}
        </Chips>
        <div className="grid grid-cols-3 gap-2">
          {PARTS.map(([key, label]) => (
            <Field key={key} label={label} hint={base > 0 && shares[key] >= 0 ? money(data, Math.round((base * shares[key]) / 100), currency) : undefined}>
              <Suffix suffix="%">
                <input
                  className={cn(inputCls, 'pr-9 tabular-nums')}
                  inputMode="decimal"
                  maxLength={5}
                  value={v[key]}
                  onChange={(e) => {
                    setV({ ...v, [key]: e.target.value.replace(/[^\d.,]/g, '') })
                    touch()
                  }}
                />
              </Suffix>
            </Field>
          ))}
        </div>
        <Field label="Ожидаемый доход, если хотите" hint="Пока зарплата не записана, план считается от этой суммы. Потом — от настоящего дохода.">
          <Suffix suffix={symbolOf(data, currency)}>
            <input
              className={cn(inputCls, 'pr-16')}
              inputMode="decimal"
              value={income}
              placeholder="0"
              onChange={(e) => {
                setIncome(e.target.value.replace(/[^\d.,\s]/g, ''))
                touch()
              }}
            />
          </Suffix>
        </Field>
        <div className="flex flex-col gap-1.5">
          <Segmented<'from' | 'only'>
            label="Когда действует"
            size="sm"
            value={scope}
            onChange={setScope}
            options={[{ value: 'from', label: 'С этого месяца' }, { value: 'only', label: 'Только этот' }]}
          />
          <span className="text-xs text-muted">
            {scope === 'only'
              ? 'Другие месяцы не изменятся.'
              : until && until !== month
                ? `Действует по ${monthTitle(until).toLowerCase()}, дальше свой план. Прошлые месяцы не изменятся.`
                : until
                  ? 'У следующего месяца свой план. Другие месяцы не изменятся.'
                  : 'Действует, пока не поменяете. Прошлые месяцы не изменятся.'}
          </span>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        {saved && <p className="text-sm text-income" role="status">{saved}</p>}
        <Actions>
          {plan && (
            <Button
              variant="danger"
              onClick={() => {
                store.update(d => ({ ...d, budgets: withPlan(d.budgets, month, null, scope === 'only') }))
                setError('')
                setSaved('План выключен')
              }}
            >
              Выключить
            </Button>
          )}
          <Button type="submit" variant="primary">Сохранить</Button>
        </Actions>
      </form>
    </Card>
  )
}

function Buckets({ store }: { store: Store }) {
  const { data } = store
  const [editing, setEditing] = useState(false)
  // подкатегория идёт за своей категорией; отдельно показываем только те, у кого своя группа
  const list = data.categories.filter(c => c.kind === 'expense' && (!c.parentId || c.bucket))
  const groups: Record<Bucket, Category[]> = { need: [], want: [] }
  for (const c of list) groups[bucketOf(data, c)].push(c)
  return (
    <Card className={cn(cardPad, 'flex flex-col gap-5')}>
      <div>
        <SectionTitle action={<LinkButton aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Готово' : 'Изменить'}</LinkButton>}>Что куда относится</SectionTitle>
        {editing && <Muted>Нажмите на категорию, чтобы перенести её в другую группу. Перенос меняет отчёты за все месяцы.</Muted>}
      </div>
      {(['need', 'want'] as const).map(b => (
        <div key={b} className="flex flex-col gap-2">
          <span className="text-sm text-muted">{BUCKET_LABEL[b]}</span>
          <Chips>
            {groups[b].map(c => (
              <Chip
                key={c.id}
                disabled={!editing}
                className={editing ? 'border-dashed border-muted' : undefined}
                aria-label={!editing ? undefined : `${categoryPath(data, c.id)}: перенести в «${BUCKET_LABEL[b === 'need' ? 'want' : 'need']}»`}
                onClick={() => store.saveCategory({ ...c, bucket: b === 'need' ? 'want' : 'need' })}
              >
                <CategoryIcon data={data} id={c.id} size="sm" />
                {categoryPath(data, c.id)}
              </Chip>
            ))}
            {!groups[b].length && <Muted>Пока пусто</Muted>}
          </Chips>
        </div>
      ))}
    </Card>
  )
}

export function BudgetPage({ store, month, setMonth }: { store: Store, month: string, setMonth: (m: string) => void }) {
  const { data } = store
  const [choosing, setChoosing] = useState(false)
  const jars = data.accounts.filter(a => a.savings)
  return (
    <>
      <MonthSwitch month={month} setMonth={setMonth} />
      <PlanForm key={month} store={store} month={month} />
      <Card className={cardPad}>
        <SectionTitle action={<LinkButton onClick={() => setChoosing(true)}>Выбрать</LinkButton>}>Куда откладываю</SectionTitle>
        <Muted>{jars.length ? jars.map(a => `${a.name} (${symbolOf(data, a.currency)})`).join(', ') : 'Счёт не выбран'}</Muted>
      </Card>
      {choosing && <SavingsSheet store={store} onClose={() => setChoosing(false)} />}
      {data.budgets.length > 1 && (
        <Card className={cardPad}>
          <SectionTitle>История плана</SectionTitle>
          <ul className="flex flex-col text-sm">
            {data.budgets.map((p, i) => {
              const last = data.budgets[i + 1] ? shiftMonth(data.budgets[i + 1].from, -1) : ''
              const title = last === p.from ? monthTitle(p.from) : last ? `${monthTitle(p.from)} — ${monthTitle(last).toLowerCase()}` : `С ${monthTitle(p.from).toLowerCase()}`
              return (
                <li key={p.from} className="flex justify-between gap-3 border-line py-2.5 not-first:border-t">
                  <span className="text-muted">{title}</span>
                  <span className="whitespace-nowrap tabular-nums">{p.off ? 'без плана' : sharesText(p)}</span>
                </li>
              )
            }).reverse()}
          </ul>
        </Card>
      )}
      <Buckets store={store} />
    </>
  )
}
