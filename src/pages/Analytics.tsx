import type { CSSProperties, ReactNode } from 'react'
import type { Bucket } from '../budget'
import type { Tx } from '../store'
import type { PageProps } from './shared'
import { useMemo, useState } from 'react'
import { BUCKET_LABEL, bucketOf } from '../budget'
import { CategoryIcon } from '../components/CategoryIcon'
import { IconChevronRight } from '../components/Icons'
import { MonthBars, monthsAround } from '../components/MonthBars'
import { TxList } from '../components/TxList'
import { categoryColor, money } from '../format'
import { byCategory, categoryName, childrenOf, inStats, monthKey, rootOf, shiftMonth, sortTxs, sumKind, todayISO } from '../store'
import { Card, cardPad, Chip, Chips, cn, Empty, SectionTitle, Segmented } from '../ui'
import { MonthSwitch, ViewSwitch } from './shared'

type Side = 'expense' | 'income'

const plural = new Intl.PluralRules('ru-RU')
const ops = (n: number) => `${n} ${({ one: 'операция', few: 'операции' } as Record<string, string>)[plural.select(n)] ?? 'операций'}`

/** Операции прошлого месяца; для текущего месяца — только по сегодняшнее число, иначе сравнение нечестное. */
function previous(txs: Tx[], month: string): Tx[] {
  const today = todayISO()
  const prev = shiftMonth(month, -1)
  const day = month === monthKey(today) ? today.slice(8, 10) : '31'
  return txs.filter(t => monthKey(t.date) === prev && t.date.slice(8, 10) <= day)
}

/** Изменение к прошлому месяцу. Рост расходов — красный, рост доходов — зелёный. */
function Change({ now, before, side, fmt }: { now: number, before: number, side: Side, fmt: (n: number, signed?: boolean) => string }) {
  const diff = Math.round(now - before)
  if (!diff)
    return <span className="text-muted">без изменений</span>
  return <span className={cn('whitespace-nowrap tabular-nums', (diff > 0) === (side === 'income') ? 'text-income' : 'text-expense')}>{fmt(diff, true)}</span>
}

const linkCls = 'flex h-8 w-fit items-center text-sm font-medium text-fg underline decoration-line underline-offset-4'
const hrefOf = (id: string) => `#/analytics/${encodeURIComponent(id)}`

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="flex flex-col text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 last:pb-0">
          <dt className="text-muted">{label}</dt>
          <dd className="font-semibold whitespace-nowrap tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const BUCKET_COLOR: Record<Bucket, string> = { need: 'var(--color-cat-blue)', want: 'var(--color-cat-orange)' }

/** Все категории месяца: сумма, доля, сравнение; раскрываются до подкатегорий. bucket — только обязательное или только желания. */
function Overview({ store, month, setMonth, view, setView, side, bucket }: PageProps & { side: Side, bucket: Bucket | null }) {
  const { data } = store
  const fmt = (n: number, signed = false) => money(data, n, view, signed)
  const s = useMemo(() => {
    const kindTxs = data.txs.filter(t => inStats(t) && t.kind === side)
    const buckets = new Map(data.categories.map(c => [c.id, bucketOf(data, c)]))
    const inBucket = (txs: Tx[], b: Bucket) => txs.filter(t => (buckets.get(t.category) ?? 'need') === b)
    const all = bucket ? inBucket(kindTxs, bucket) : kindTxs
    const txs = all.filter(t => monthKey(t.date) === month)
    const before = previous(all, month)
    const counts = new Map<string, number>()
    for (const t of txs) {
      const root = rootOf(data, t.category)
      counts.set(root, (counts.get(root) ?? 0) + 1)
    }
    return {
      // обязательное против желаний — всегда от всех расходов месяца
      split: (['need', 'want'] as const).map(b => ({
        b,
        value: sumKind(data, inBucket(kindTxs.filter(t => monthKey(t.date) === month), b), side, view),
        before: sumKind(data, inBucket(previous(kindTxs, month), b), side, view),
      })),
      total: sumKind(data, txs, side, view),
      before: sumKind(data, before, side, view),
      cats: byCategory(data, txs, side, view),
      prev: new Map(byCategory(data, before, side, view).map(c => [c.key, c.value])),
      counts,
      count: txs.length,
      months: monthsAround(month).map(m => ({ month: m, value: sumKind(data, all.filter(t => monthKey(t.date) === m), side, view) })),
    }
  }, [data, month, view, side, bucket])
  const splitTotal = s.split[0].value + s.split[1].value
  const pct = (n: number) => `${Math.round((n / s.total) * 100)}%`
  const versus = month === monthKey(todayISO()) ? 'К прошлому месяцу на это число' : 'К прошлому месяцу'

  return (
    <>
      <MonthSwitch month={month} setMonth={setMonth} />
      <Segmented<Side> label="Что показать" value={side} onChange={v => (location.hash = v === 'income' ? '/analytics/income' : '/analytics')} options={[{ value: 'expense', label: 'Расходы', tone: 'expense' }, { value: 'income', label: 'Доходы', tone: 'income' }]} />
      {side === 'expense' && (
        <Card className={cardPad}>
          <SectionTitle action={<a href="#/settings/expense" className="flex h-8 items-center px-1 text-sm font-medium underline decoration-line underline-offset-4">Группы</a>}>Обязательное и желания</SectionTitle>
          <div className="mb-2 flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            {splitTotal > 0 && s.split.filter(x => x.value > 0).map(x => <span key={x.b} className={cn('block h-full bg-(--c) transition-all duration-500', bucket && bucket !== x.b && 'opacity-30')} style={{ '--c': BUCKET_COLOR[x.b], 'width': `${(x.value / splitTotal) * 100}%` } as CSSProperties} />)}
          </div>
          <div className="-mx-2 flex flex-col">
            {s.split.map(x => (
              // повторное нажатие снимает выбор
              <a key={x.b} href={bucket === x.b ? '#/analytics' : `#/analytics/${x.b}`} aria-current={bucket === x.b ? 'true' : undefined} className={cn('flex min-h-14 items-center gap-3 rounded-md px-2 py-2 transition-colors active:bg-surface-2', bucket === x.b && 'bg-surface-2')}>
                <span className="size-2.5 shrink-0 rounded-full bg-(--c)" style={{ '--c': BUCKET_COLOR[x.b] } as CSSProperties} aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{BUCKET_LABEL[x.b]}</span>
                  <span className="text-xs text-muted">
                    {`${versus}: `}
                    <Change now={x.value} before={x.before} side={side} fmt={fmt} />
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap tabular-nums">{fmt(x.value)}</span>
                <span className="w-9 text-right text-xs text-muted tabular-nums">{splitTotal > 0 ? `${Math.round((x.value / splitTotal) * 100)}%` : '–'}</span>
              </a>
            ))}
          </div>
        </Card>
      )}
      <Card className={cn(cardPad, 'flex flex-col gap-4')}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">{bucket ? `${BUCKET_LABEL[bucket]} за месяц` : 'Всего за месяц'}</p>
          <ViewSwitch data={data} view={view} setView={setView} />
        </div>
        <p className="text-3xl font-semibold tracking-tight tabular-nums" aria-live="polite">{fmt(s.total)}</p>
        <MonthBars items={s.months} month={month} setMonth={setMonth} fmt={fmt} color={bucket ? BUCKET_COLOR[bucket] : undefined} />
        <Facts rows={[[versus, <Change key="c" now={s.total} before={s.before} side={side} fmt={fmt} />], ['Операций', s.count]]} />
      </Card>

      <Card className={cardPad}>
        <SectionTitle action={bucket && <a href="#/analytics" className="flex h-8 items-center px-1 text-sm font-medium underline decoration-line underline-offset-4">Показать все</a>}>{bucket ? BUCKET_LABEL[bucket] : 'Все категории'}</SectionTitle>
        {!s.cats.length && <Empty>В этом месяце операций нет</Empty>}
        <ul className="flex flex-col">
          {s.cats.map(c => (
            <li key={c.key} className="border-line not-first:border-t">
              <details className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-2.5">
                  <CategoryIcon data={data} id={c.key} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="font-semibold whitespace-nowrap tabular-nums">{fmt(c.value)}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                        <span className="block h-full rounded-full bg-(--c)" style={{ '--c': categoryColor(data, c.key), 'width': `${(c.value / s.cats[0].value) * 100}%` } as CSSProperties} />
                      </span>
                      <span className="w-9 text-right text-xs text-muted tabular-nums">{pct(c.value)}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-90"><IconChevronRight /></span>
                </summary>
                <div className="flex animate-enter flex-col gap-2 pb-4 pl-13 text-sm">
                  <p className="flex flex-col text-muted">
                    <span>{ops(s.counts.get(c.key) ?? 0)}</span>
                    <span>
                      {`${versus}: `}
                      <Change now={c.value} before={s.prev.get(c.key) ?? 0} side={side} fmt={fmt} />
                    </span>
                  </p>
                  {c.parts.map(p => (
                    <a key={p.key} href={p.key === c.key ? `${hrefOf(c.key)}/own` : hrefOf(p.key)} className="flex min-h-10 items-center gap-2 rounded-md pl-2 transition-colors active:bg-surface-2">
                      <CategoryIcon data={data} id={p.key} size="sm" />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="whitespace-nowrap tabular-nums">{fmt(p.value)}</span>
                      <span className="w-9 text-right text-xs text-muted tabular-nums">{`${Math.round((p.value / c.value) * 100)}%`}</span>
                    </a>
                  ))}
                  {c.key && <a href={hrefOf(c.key)} className={linkCls}>Все операции</a>}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

/** Одна категория: по месяцам, по подкатегориям и все её операции. start — какую часть показать сначала. */
function CategoryView({ store, month, setMonth, view, setView, openTx, root, start }: PageProps & { root: string, start: string }) {
  const { data } = store
  const fmt = (n: number, signed = false) => money(data, n, view, signed)
  const side: Side = data.categories.find(c => c.id === root)?.kind ?? 'expense'
  const subs = childrenOf(data, root)
  // '' — вся категория вместе с подкатегориями; id самой категории — только «Общее»
  const [only, setOnly] = useState(start)
  const s = useMemo(() => {
    const all = data.txs.filter(t => inStats(t) && t.kind === side && (only ? t.category === only : rootOf(data, t.category) === root))
    const everything = data.txs.filter(t => inStats(t) && t.kind === side && monthKey(t.date) === month)
    const txs = sortTxs(all.filter(t => monthKey(t.date) === month))
    return {
      txs,
      total: sumKind(data, txs, side, view),
      before: sumKind(data, previous(all, month), side, view),
      share: sumKind(data, everything, side, view),
      months: monthsAround(month).map(m => ({ month: m, value: sumKind(data, all.filter(t => monthKey(t.date) === m), side, view) })),
    }
  }, [data, month, view, side, only, root])
  const versus = month === monthKey(todayISO()) ? 'К прошлому месяцу на это число' : 'К прошлому месяцу'

  return (
    <>
      <MonthSwitch month={month} setMonth={setMonth} />
      {subs.length > 0 && (
        <Chips role="radiogroup" aria-label="Подкатегория">
          <Chip soft role="radio" aria-checked={!only} onClick={() => setOnly('')}>Всё вместе</Chip>
          {[root, ...subs.map(c => c.id)].map(id => (
            <Chip key={id} soft role="radio" aria-checked={only === id} onClick={() => setOnly(id)}>
              <CategoryIcon data={data} id={id} size="sm" />
              {id === root ? 'Общее' : categoryName(data, id)}
            </Chip>
          ))}
        </Chips>
      )}
      <Card className={cn(cardPad, 'flex flex-col gap-4')}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted">{side === 'income' ? 'Получено за месяц' : 'Потрачено за месяц'}</p>
          <ViewSwitch data={data} view={view} setView={setView} />
        </div>
        <p className="text-3xl font-semibold tracking-tight tabular-nums" aria-live="polite">{fmt(s.total)}</p>
        <MonthBars items={s.months} month={month} setMonth={setMonth} fmt={fmt} color={categoryColor(data, only || root)} />
        <Facts
          rows={[
            [versus, <Change key="c" now={s.total} before={s.before} side={side} fmt={fmt} />],
            [side === 'income' ? 'Доля всех доходов' : 'Доля всех расходов', s.share > 0 ? `${Math.round((s.total / s.share) * 100)}%` : '–'],
            ['Операций', s.txs.length],
            ['В среднем за раз', s.txs.length ? fmt(Math.round(s.total / s.txs.length)) : '–'],
          ]}
        />
      </Card>
      <TxList key={`${month}|${only}`} txs={s.txs} data={data} view={view} onOpen={openTx} empty="В этом месяце операций нет" />
    </>
  )
}

/** #/analytics — расходы, …/need и …/want — обязательное и желания, …/income — доходы, #/analytics/<id> — категория или подкатегория, …/own — только «Общее». */
export default function AnalyticsPage(props: PageProps) {
  const { sub, tail, store: { data } } = props
  if (data.categories.some(c => c.id === sub)) {
    const root = rootOf(data, sub)
    return <CategoryView {...props} root={root} start={root !== sub || tail === 'own' ? sub : ''} />
  }
  return <Overview {...props} side={sub === 'income' ? 'income' : 'expense'} bucket={sub === 'need' || sub === 'want' ? sub : null} />
}
