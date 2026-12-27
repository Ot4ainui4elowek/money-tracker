/**
 * План месяца: какую долю дохода потратить на обязательное, на желания и сколько отложить (например, 50 / 30 / 20).
 * План хранится с месяцем, с которого он действует (как история курсов): новые проценты не меняют прошлые месяцы.
 */
import type { Category, Data, Tx } from './store'
import { convert, monthKey, shiftMonth, sumKind, todayISO, txIn } from './store'

/** Группа расходов в плане */
export type Bucket = 'need' | 'want'

export const BUCKET_LABEL: Record<Bucket, string> = { need: 'Обязательное', want: 'Желания' }

export interface Shares {
  /** Доли в процентах, вместе 100 */
  need: number
  want: number
  save: number
  /** Ожидаемый доход: пока зарплата не записана, план считается от него; 0 — не задан */
  income: number
  /** Валюта ожидаемого дохода */
  currency: string
}

/** План, действующий с месяца from (YYYY-MM) до следующей записи. off — с этого месяца плана нет. */
export interface BudgetPlan extends Shares {
  from: string
  off?: boolean
}

export const PRESETS: [number, number, number][] = [[50, 30, 20], [60, 20, 20], [50, 15, 35], [80, 0, 20]]

export const sharesText = (p: Shares) => `${p.need} / ${p.want} / ${p.save}`

const pointAt = (list: BudgetPlan[], month: string) => list.filter(p => p.from <= month).at(-1)

/** План месяца; undefined — не настроен или выключен. */
export function planAt(data: Data, month: string): BudgetPlan | undefined {
  const p = pointAt(data.budgets, month)
  return p?.off ? undefined : p
}

const sameShares = (a: BudgetPlan, b: BudgetPlan) =>
  !!a.off === !!b.off && (!!a.off || (a.need === b.need && a.want === b.want && a.save === b.save && a.income === b.income && a.currency === b.currency))

/**
 * Меняет план с месяца month; shares = null — выключить.
 * only — только на этот месяц: со следующего возвращается то, что действовало раньше.
 */
export function withPlan(list: BudgetPlan[], month: string, shares: Shares | null, only: boolean): BudgetPlan[] {
  const none = { need: 0, want: 0, save: 0, income: 0, currency: 'USD', off: true }
  const before = pointAt(list, month)
  const out = list.filter(p => p.from !== month)
  out.push(shares ? { ...shares, from: month } : { ...none, from: month })
  const next = shiftMonth(month, 1)
  if (only && !list.some(p => p.from === next))
    out.push(before ? { ...before, from: next } : { ...none, from: next })
  out.sort((a, b) => a.from.localeCompare(b.from))
  // повтор предыдущей записи (и «выключено» в самом начале) ничего не меняет
  const clean: BudgetPlan[] = []
  for (const p of out) {
    const prev = clean.at(-1)
    if (prev ? !sameShares(prev, p) : !p.off)
      clean.push(p)
  }
  return clean
}

/** До какого месяца действует план месяца month: последний месяц перед следующей записью или null — без конца. */
export function planUntil(data: Data, month: string): string | null {
  const next = data.budgets.find(p => p.from > month)
  return next ? shiftMonth(next.from, -1) : null
}

/** Проверяет планы из хранилища, файла или облака. */
export function parseBudgets(raw: unknown): BudgetPlan[] {
  if (!Array.isArray(raw))
    return []
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  const byMonth = new Map<string, BudgetPlan>()
  for (const p of raw as Partial<BudgetPlan>[]) {
    if (!p || typeof p.from !== 'string' || !/^\d{4}-\d{2}$/.test(p.from))
      continue
    const plan = { from: p.from, need: n(p.need), want: n(p.want), save: n(p.save), income: n(p.income), currency: typeof p.currency === 'string' && p.currency ? p.currency : 'USD' }
    if (p.off === true)
      byMonth.set(p.from, { ...plan, off: true })
    else if (Math.abs(plan.need + plan.want + plan.save - 100) < 0.01)
      byMonth.set(p.from, plan)
  }
  return [...byMonth.values()].sort((a, b) => a.from.localeCompare(b.from))
}

// Пока группа не выбрана, она угадывается по иконке: отдых, подарки, сладости и покупки для себя — желания
const WANT_ICONS = new Set(['shirt', 'popcorn', 'gift', 'heart', 'coffee', 'party', 'palm', 'cigarette', 'sparkles', 'beer', 'wine', 'gamepad', 'film', 'music', 'plane', 'cake', 'ice-cream', 'pizza', 'gem', 'footprints', 'flower', 'martini', 'ticket'])

const guessBucket = (icon: string): Bucket => (WANT_ICONS.has(icon) ? 'want' : 'need')

/** Группа категории: своя, иначе как у категории, в которую она входит, иначе по иконке. */
export function bucketOf(data: Data, c: Category | undefined): Bucket {
  if (!c)
    return 'need'
  if (c.bucket)
    return c.bucket
  const parent = c.parentId ? data.categories.find(x => x.id === c.parentId) : undefined
  return parent ? bucketOf(data, parent) : guessBucket(c.icon)
}

export interface BudgetReport {
  plan: BudgetPlan
  /** Доход, от которого считаются проценты */
  base: number
  /** Доход взят из плана: настоящий ещё не записан полностью */
  expected: boolean
  spent: Record<Bucket, number>
  limit: Record<Bucket, number>
  /** Сколько нужно оставить */
  goal: number
  /** Сколько остаётся после трат */
  rest: number
  /** Сколько ещё можно потратить, не трогая отложенное; меньше нуля — перерасход */
  left: number
}

/** Факт против плана. txs — операции этого месяца, входящие в статистику. */
export function budgetReport(data: Data, txs: Tx[], month: string, to: string): BudgetReport | null {
  const plan = planAt(data, month)
  if (!plan)
    return null
  const actual = sumKind(data, txs, 'income', to)
  const wanted = data.currencies.some(c => c.code === plan.currency) ? convert(data, plan.income, plan.currency, to, `${month}-01`) : 0
  // месяц ещё идёт — зарплата может прийти позже; в прошедшем месяце считаем от того, что пришло
  const open = month >= monthKey(todayISO())
  const expected = wanted > 0 && (open ? wanted > actual : actual === 0)
  const base = expected ? wanted : actual
  const spent = { need: 0, want: 0 }
  const buckets = new Map(data.categories.map(c => [c.id, bucketOf(data, c)]))
  for (const t of txs) {
    if (t.kind === 'expense')
      spent[buckets.get(t.category) ?? 'need'] += txIn(data, t, to)
  }
  const part = (p: number) => (base * p) / 100
  const rest = base - spent.need - spent.want
  return { plan, base, expected, spent, limit: { need: part(plan.need), want: part(plan.want) }, goal: part(plan.save), rest, left: rest - part(plan.save) }
}
