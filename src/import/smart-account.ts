/**
 * Импорт выгрузки «Умного счёта» (Money Manager) в формате .xlsx.
 *
 * Колонки: период | Активы | Категория | Подкатегория | Заметки | <осн. валюта> | Доход/Расход | Ярлык | Детали | Сумма | Валюта | Активы
 * - «Активы» (первая) — счёт; последняя «Активы» — сумма в валюте этого счёта.
 * - «Сумма» + «Валюта» — сумма в валюте операции; колонка с кодом валюты — сумма в основной валюте приложения.
 * - Перевод — две строки с одинаковым временем: «Снятие» (счёт-источник, в «Категории» — получатель,
 *   сумма в валюте источника) и «Перечисление» (счёт-получатель, в «Категории» — источник, сумма в его валюте).
 */
import type { Account, Category, Data, Tx } from '../store'
import type { Cell } from './xlsx'
import { normalizeCategory, todayISO, uid, withRate } from '../store'
import { excelDate } from './xlsx'

type SrcType = 'expense' | 'income' | 'in' | 'out'

export interface SrcRow {
  at: Date
  account: string
  category: string
  note: string
  type: SrcType
  /** Сумма в основной валюте файла */
  main: number
  /** Сумма и валюта операции */
  amount: number
  currency: string
  /** Сумма в валюте счёта */
  accAmount: number
}

export interface SrcAccount {
  name: string
  currency: string
  count: number
}

export interface ImportPlan {
  mainCode: string
  rows: SrcRow[]
  accounts: SrcAccount[]
  /** Сколько основной валюты файла за 1 единицу валюты (по последней операции) */
  mainPer: Record<string, number>
  from: string
  to: string
  stats: { expense: number, income: number, transfer: number }
}

const norm = (s: Cell) => String(s ?? '').trim().toLowerCase().replace(/^b/, 'в')

function toDate(v: Cell): Date | null {
  if (typeof v === 'number')
    return excelDate(v)
  if (typeof v === 'string') {
    // 03.12.2026 14:20[:29] или ISO
    const m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\D+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
    if (m)
      return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

const numOf = (v: Cell) => {
  if (typeof v === 'number')
    return v
  const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : Number.NaN
}

const TYPES: Record<string, SrcType> = { расход: 'expense', доход: 'income', перечисление: 'in', снятие: 'out' }

export function parseSmartAccount(table: Cell[][]): ImportPlan {
  const head = (table[0] ?? []).map(norm)
  const find = (name: string, from = 0) => head.indexOf(name, from)
  const col = {
    date: find('период'),
    account: find('активы'),
    category: find('категория'),
    note: find('заметки'),
    type: find('доход/расход'),
    amount: find('сумма'),
    currency: find('валюта'),
    accAmount: head.lastIndexOf('активы'),
  }
  if (Object.values(col).some(i => i < 0) || col.accAmount === col.account)
    throw new Error('Не похоже на выгрузку «Умного счёта»: нет нужных колонок')
  // Колонка основной валюты стоит перед «Доход/Расход» и называется кодом валюты
  const mainIdx = col.type - 1
  const mainCode = String(table[0][mainIdx] ?? '').trim().toUpperCase()

  const rows: SrcRow[] = []
  for (const r of table.slice(1)) {
    const at = toDate(r[col.date])
    const type = TYPES[norm(r[col.type])]
    const account = String(r[col.account] ?? '').trim()
    const accAmount = Math.abs(numOf(r[col.accAmount]))
    if (!at || !type || !account || !Number.isFinite(accAmount))
      continue
    const amount = Math.abs(numOf(r[col.amount]))
    rows.push({
      at,
      account,
      category: String(r[col.category] ?? '').trim(),
      note: String(r[col.note] ?? '').trim(),
      type,
      main: Math.abs(numOf(r[mainIdx])),
      amount: Number.isFinite(amount) ? amount : accAmount,
      currency: String(r[col.currency] ?? mainCode).trim().toUpperCase() || mainCode,
      accAmount,
    })
  }
  if (!rows.length)
    throw new Error('В файле нет операций')

  // Валюта счёта: в строках, где сумма в валюте счёта совпадает с суммой операции, валюта операции — валюта счёта
  const votes = new Map<string, Map<string, number>>()
  const counts = new Map<string, number>()
  const vote = (acc: string, cur: string, w: number) => {
    const m = votes.get(acc) ?? new Map<string, number>()
    m.set(cur, (m.get(cur) ?? 0) + w)
    votes.set(acc, m)
  }
  for (const r of rows) {
    counts.set(r.account, (counts.get(r.account) ?? 0) + 1)
    if (Math.abs(r.amount - r.accAmount) < 0.005)
      vote(r.account, r.currency, r.currency === mainCode ? 1 : 3)
    if (r.type === 'in' || r.type === 'out')
      counts.set(r.category, counts.get(r.category) ?? 0)
  }
  const accounts: SrcAccount[] = [...counts].map(([name, count]) => {
    const m = votes.get(name)
    const currency = m ? [...m].sort((a, b) => b[1] - a[1])[0][0] : mainCode
    return { name, currency, count }
  }).sort((a, b) => b.count - a.count)

  // Курсы из файла: последняя операция в каждой валюте
  const mainPer: Record<string, number> = { [mainCode]: 1 }
  for (const r of [...rows].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (r.currency !== mainCode && r.amount > 0 && r.main > 0)
      mainPer[r.currency] = r.main / r.amount
  }

  const times = rows.map(r => r.at.getTime())
  const iso = (t: number) => dateISO(new Date(t))
  return {
    mainCode,
    rows,
    accounts,
    mainPer,
    from: iso(Math.min(...times)),
    to: iso(Math.max(...times)),
    stats: {
      expense: rows.filter(r => r.type === 'expense').length,
      income: rows.filter(r => r.type === 'income').length,
      transfer: rows.filter(r => r.type === 'out').length || rows.filter(r => r.type === 'in').length,
    },
  }
}

function dateISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Короткий устойчивый хеш: повторный импорт того же файла не создаёт дублей. */
function hash(s: string): string {
  let h1 = 0xDEADBEEF
  let h2 = 0x41C6CE57
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** Куда класть операции счёта из файла: существующий счёт или новый (обычный / копилка). */
export type AccountTarget = { existing: string } | { create: 'account' | 'savings' }

export function defaultTargets(data: Data, plan: ImportPlan): Record<string, AccountTarget> {
  const out: Record<string, AccountTarget> = {}
  for (const a of plan.accounts) {
    const same = data.accounts.find(x => x.name.trim().toLowerCase() === a.name.toLowerCase() && x.currency === a.currency)
    out[a.name] = same ? { existing: same.id } : { create: /отлож|копил|сбереж|накоп/i.test(a.name) ? 'savings' : 'account' }
  }
  return out
}

export interface ImportResult {
  data: Data
  added: number
  skipped: number
  newAccounts: number
  newCategories: number
  newCurrencies: string[]
}

export function applyImport(data: Data, plan: ImportPlan, targets: Record<string, AccountTarget>, useFileRates: boolean, cleanup = false): ImportResult {
  const currencies = data.currencies.map(c => ({ ...c }))
  const newCurrencies: string[] = []
  // Курс «сколько за 1 $» из файла: (осн. за 1 $) / (осн. за 1 X)
  const fileRate = (code: string) => {
    const usd = plan.mainCode === 'USD' ? 1 : plan.mainPer.USD
    const x = plan.mainPer[code]
    return usd && x ? usd / x : undefined
  }
  for (const a of plan.accounts) {
    if (!currencies.some(c => c.code === a.currency)) {
      currencies.push({ code: a.currency, symbol: a.currency, name: a.currency, rate: fileRate(a.currency) ?? 1 })
      newCurrencies.push(a.currency)
    }
  }
  if (useFileRates) {
    for (const [i, c] of currencies.entries()) {
      const r = fileRate(c.code)
      if (c.code === 'USD' || !r)
        continue
      const rate = Math.round(r * 1e4) / 1e4
      // есть история курсов — курс из файла становится новой точкой с сегодняшнего дня
      currencies[i] = c.history ? withRate(c, rate, todayISO()) : { ...c, rate }
    }
  }

  const accounts: Account[] = [...data.accounts]
  const accId = new Map<string, string>()
  let newAccounts = 0
  for (const a of plan.accounts) {
    const t = targets[a.name] ?? { create: 'account' }
    if ('existing' in t && accounts.some(x => x.id === t.existing)) {
      accId.set(a.name, t.existing)
    }
    else {
      const id = uid()
      accounts.push({ id, name: a.name, currency: a.currency, savings: 'create' in t && t.create === 'savings', target: 0, initial: 0 })
      accId.set(a.name, id)
      newAccounts++
    }
  }
  const curOf = (id: string) => accounts.find(a => a.id === id)!.currency
  const mainPer = (code: string) => plan.mainPer[code]
  const conv = (v: number, from: string, to: string) => {
    if (from === to)
      return v
    const a = mainPer(from)
    const b = mainPer(to)
    if (a && b)
      return (v * a) / b
    const ra = currencies.find(c => c.code === from)?.rate ?? 1
    const rb = currencies.find(c => c.code === to)?.rate ?? 1
    return (v / ra) * rb
  }

  const categories: Category[] = [...data.categories]
  let newCategories = 0
  const catId = (name: string, kind: 'expense' | 'income') => {
    const n = name || 'Другое'
    // source — имя из файла: после переименования категории новые операции попадут в неё же
    const fresh = normalizeCategory({ id: uid(), name: n, kind, source: n })
    let c = categories.find(x => x.kind === kind && x.source === n)
      ?? categories.find(x => x.kind === kind && !x.parentId && (x.source ?? x.name) === n)
      ?? categories.find(x => x.kind === kind && !x.parentId && x.name.toLowerCase() === fresh.name.toLowerCase())
    if (!c) {
      c = fresh
      categories.push(c)
      newCategories++
    }
    return c.id
  }

  const existing = new Set(data.txs.map(t => t.id))
  const txs: Tx[] = []
  let skipped = 0
  const push = (t: Tx) => {
    if (existing.has(t.id)) {
      skipped++
      return
    }
    existing.add(t.id)
    txs.push(t)
  }
  const key = (r: SrcRow) => `${r.at.getTime()}|${r.account}|${r.category}|${r.type}|${r.accAmount}|${r.note}`

  // Переводы: пары «Снятие» + «Перечисление» с одним временем
  const ins = plan.rows.filter(r => r.type === 'in')
  const used = new Set<SrcRow>()
  for (const r of plan.rows) {
    if (r.type === 'expense' || r.type === 'income') {
      const id = `sa-${hash(key(r))}`
      if (existing.has(id)) {
        skipped++
        continue
      }
      push({
        id,
        kind: r.type,
        accountId: accId.get(r.account)!,
        amount: r.accAmount,
        category: catId(r.category, r.type),
        date: dateISO(r.at),
        note: r.note,
        createdAt: r.at.getTime(),
      })
      continue
    }
    if (r.type !== 'out')
      continue
    const pair = ins.find(p => !used.has(p) && p.at.getTime() === r.at.getTime() && p.account === r.category && p.category === r.account)
    if (pair)
      used.add(pair)
    const from = accId.get(r.account)!
    const to = accId.get(r.category)
    if (!to || to === from)
      continue
    push({
      id: `sa-${hash(key(r))}`,
      kind: 'transfer',
      accountId: from,
      amount: r.accAmount,
      toAccountId: to,
      toAmount: Math.round((pair ? pair.accAmount : conv(r.accAmount, curOf(from), curOf(to))) * 100) / 100,
      category: '',
      date: dateISO(r.at),
      note: r.note || pair?.note || '',
      createdAt: r.at.getTime(),
    })
  }
  // «Перечисление» без пары
  for (const p of ins) {
    if (used.has(p))
      continue
    const to = accId.get(p.account)!
    const from = accId.get(p.category)
    if (!from || from === to)
      continue
    push({
      id: `sa-${hash(key(p))}`,
      kind: 'transfer',
      accountId: from,
      amount: Math.round(conv(p.accAmount, curOf(to), curOf(from)) * 100) / 100,
      toAccountId: to,
      toAmount: p.accAmount,
      category: '',
      date: dateISO(p.at),
      note: p.note,
      createdAt: p.at.getTime(),
    })
  }

  let allTxs = [...data.txs, ...txs]
  let finalAccounts = accounts
  let finalCategories = categories
  if (cleanup) {
    // Убираем пустые счета (без операций и остатка) и категории без операций — например, стандартные
    const usedAcc = new Set(allTxs.flatMap(t => [t.accountId, t.toAccountId ?? '']))
    finalAccounts = accounts.filter(a => usedAcc.has(a.id) || a.initial !== 0)
    const usedCat = new Set(allTxs.map(t => `${t.kind}|${t.category}`))
    const inUse = (c: Category) => usedCat.has(`${c.kind}|${c.id}`)
    // категория без своих операций остаётся, если они есть у её подкатегорий
    finalCategories = categories.filter(c => inUse(c) || categories.some(x => x.parentId === c.id && inUse(x)))
    for (const kind of ['expense', 'income'] as const) {
      if (!finalCategories.some(c => c.kind === kind))
        finalCategories.push(categories.find(c => c.kind === kind) ?? { id: uid(), name: 'Другое', kind, icon: 'other' })
    }
    allTxs = allTxs.filter(t => finalAccounts.some(a => a.id === t.accountId))
  }
  // Счёт по умолчанию: прежний, если остался, иначе самый частый обычный счёт из файла
  const keepDefault = finalAccounts.some(a => a.id === data.defaultAccountId)
  const busiest = plan.accounts.map(a => accId.get(a.name)!).find(id => finalAccounts.some(a => a.id === id && !a.savings))
  return {
    data: {
      ...data,
      currencies,
      accounts: finalAccounts,
      categories: finalCategories,
      txs: allTxs,
      defaultAccountId: keepDefault ? data.defaultAccountId : busiest ?? finalAccounts.find(a => !a.savings)?.id ?? '',
    },
    added: txs.length,
    skipped,
    newAccounts,
    newCategories,
    newCurrencies,
  }
}
