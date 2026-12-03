import { useCallback, useEffect, useState } from 'react'

export type Kind = 'expense' | 'income' | 'transfer'

/** Валюта. rate — сколько единиц валюты дают за 1 доллар (у USD всегда 1). */
export interface Currency {
  code: string
  symbol: string
  name: string
  rate: number
}

/** Счёт: кошелёк, карта или копилка (savings). Деньги на счёте — в его валюте. */
export interface Account {
  id: string
  name: string
  currency: string
  /** Копилка: деньги отложены, в «свободные» не входят */
  savings: boolean
  /** Цель копилки, 0 — без цели */
  target: number
  /** Сколько было на счёте при создании */
  initial: number
}

/**
 * Операция.
 * expense/income: amount — в валюте счёта accountId.
 * transfer: со счёта accountId списано amount (его валюта), на toAccountId пришло toAmount (его валюта).
 */
export interface Tx {
  id: string
  kind: Kind
  accountId: string
  amount: number
  toAccountId?: string
  toAmount?: number
  /** Категория для expense/income */
  category: string
  /** YYYY-MM-DD */
  date: string
  note: string
  createdAt: number
}

export interface Data {
  version: 2
  currencies: Currency[]
  accounts: Account[]
  /** Основная валюта: в ней итоги и графики */
  mainCurrency: string
  /** Счёт, который подставляется в новую операцию */
  defaultAccountId: string
  txs: Tx[]
  categories: { expense: string[], income: string[] }
}

const KEY = 'money-tracker:v2'

export const DEFAULT_CATEGORIES = {
  expense: ['Продукты', 'Кафе', 'Транспорт', 'Жильё', 'Связь', 'Здоровье', 'Одежда', 'Развлечения', 'Подарки', 'Другое'],
  income: ['Зарплата', 'Подработка', 'Подарок', 'Кэшбэк', 'Другое'],
}

/** Основные мировые валюты. Курсы примерные — их правит пользователь в настройках. */
export const DEFAULT_CURRENCIES: Currency[] = [
  { code: 'USD', symbol: '$', name: 'Доллар США', rate: 1 },
  { code: 'EUR', symbol: '€', name: 'Евро', rate: 0.86 },
  { code: 'GBP', symbol: '£', name: 'Фунт стерлингов', rate: 0.75 },
  { code: 'CHF', symbol: '₣', name: 'Швейцарский франк', rate: 0.8 },
  { code: 'CNY', symbol: '¥', name: 'Китайский юань', rate: 7.1 },
  { code: 'JPY', symbol: 'JP¥', name: 'Японская иена', rate: 150 },
  { code: 'RUB', symbol: '₽', name: 'Российский рубль', rate: 80 },
  { code: 'UAH', symbol: '₴', name: 'Украинская гривна', rate: 41 },
  { code: 'MDL', symbol: 'L', name: 'Молдавский лей', rate: 17 },
  { code: 'TRY', symbol: '₺', name: 'Турецкая лира', rate: 40 },
  { code: 'KZT', symbol: '₸', name: 'Казахстанский тенге', rate: 510 },
]

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function emptyData(): Data {
  const main = { id: uid(), name: 'Доллары', currency: 'USD', savings: false, target: 0, initial: 0 }
  return {
    version: 2,
    currencies: structuredClone(DEFAULT_CURRENCIES),
    accounts: [main, { id: uid(), name: 'Подушка безопасности', currency: 'USD', savings: true, target: 0, initial: 0 }],
    mainCurrency: 'USD',
    defaultAccountId: main.id,
    txs: [],
    categories: structuredClone(DEFAULT_CATEGORIES),
  }
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Проверяет и приводит к нужному виду данные из хранилища или файла импорта. */
export function parseData(raw: unknown): Data {
  if (!raw || typeof raw !== 'object')
    throw new Error('Файл не похож на данные приложения')
  const r = raw as Partial<Data>
  if (r.version !== 2 || !Array.isArray(r.txs) || !Array.isArray(r.accounts) || !Array.isArray(r.currencies))
    throw new Error('Неизвестный формат файла')

  const currencies = r.currencies
    .filter(c => c && typeof c.code === 'string' && c.code.trim())
    .map(c => ({ code: c.code.trim(), symbol: String(c.symbol || c.code), name: String(c.name || c.code), rate: c.code === 'USD' ? 1 : num(c.rate, 1) || 1 }))
  if (!currencies.some(c => c.code === 'USD'))
    currencies.unshift(DEFAULT_CURRENCIES[0])
  const codes = new Set(currencies.map(c => c.code))

  const accounts = r.accounts
    .filter(a => a && typeof a.name === 'string' && codes.has(a.currency))
    .map(a => ({ id: String(a.id || uid()), name: a.name, currency: a.currency, savings: !!a.savings, target: num(a.target), initial: num(a.initial) }))
  const ids = new Set(accounts.map(a => a.id))

  const kinds: Kind[] = ['expense', 'income', 'transfer']
  const txs = r.txs
    .filter(t => t && kinds.includes(t.kind) && ids.has(t.accountId) && Number.isFinite(t.amount)
      && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
      && (t.kind !== 'transfer' || (ids.has(t.toAccountId ?? '') && Number.isFinite(t.toAmount))))
    .map(t => ({ ...t, id: String(t.id || uid()), category: String(t.category ?? ''), note: String(t.note ?? ''), createdAt: num(t.createdAt, Date.now()) }))

  const cats = r.categories
  return {
    version: 2,
    currencies,
    accounts,
    mainCurrency: codes.has(r.mainCurrency ?? '') ? r.mainCurrency! : 'USD',
    defaultAccountId: ids.has(r.defaultAccountId ?? '') ? r.defaultAccountId! : accounts.find(a => !a.savings)?.id ?? '',
    txs,
    categories: {
      expense: Array.isArray(cats?.expense) && cats.expense.length ? cats.expense.map(String) : [...DEFAULT_CATEGORIES.expense],
      income: Array.isArray(cats?.income) && cats.income.length ? cats.income.map(String) : [...DEFAULT_CATEGORIES.income],
    },
  }
}

function load(): Data {
  try {
    const s = localStorage.getItem(KEY)
    if (s)
      return parseData(JSON.parse(s))
  }
  catch (e) {
    console.error('Не удалось прочитать данные', e)
  }
  return emptyData()
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item]
}

export function useStore() {
  const [data, setData] = useState<Data>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    }
    catch (e) {
      console.error('Не удалось сохранить данные', e)
    }
  }, [data])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY)
        setData(load())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  const update = useCallback((fn: (d: Data) => Data) => setData(fn), [])

  return {
    data,
    update,
    saveTx: (tx: Tx) => update(d => ({ ...d, txs: upsert(d.txs, tx) })),
    deleteTx: (id: string) => update(d => ({ ...d, txs: d.txs.filter(t => t.id !== id) })),
    saveAccount: (a: Account) => update(d => ({ ...d, accounts: upsert(d.accounts, a), defaultAccountId: d.defaultAccountId || (a.savings ? '' : a.id) })),
    /** Удаляет счёт вместе с его операциями */
    deleteAccount: (id: string) => update((d) => {
      const accounts = d.accounts.filter(a => a.id !== id)
      return {
        ...d,
        accounts,
        txs: d.txs.filter(t => t.accountId !== id && t.toAccountId !== id),
        defaultAccountId: d.defaultAccountId === id ? accounts.find(a => !a.savings)?.id ?? '' : d.defaultAccountId,
      }
    }),
    saveCurrency: (c: Currency, oldCode?: string) => update((d) => {
      const code = oldCode ?? c.code
      const exists = d.currencies.some(x => x.code === code)
      const currencies = exists ? d.currencies.map(x => x.code === code ? c : x) : [...d.currencies, c]
      // смена кода — переименовываем у счетов
      const rename = (x: string) => (oldCode && x === oldCode ? c.code : x)
      return {
        ...d,
        currencies,
        accounts: d.accounts.map(a => ({ ...a, currency: rename(a.currency) })),
        mainCurrency: rename(d.mainCurrency),
      }
    }),
    deleteCurrency: (code: string) => update(d => ({ ...d, currencies: d.currencies.filter(c => c.code !== code) })),
    replace: setData,
    reset: () => setData(emptyData()),
  }
}

export type Store = ReturnType<typeof useStore>

// ---------- Курсы и балансы ----------

export function rateOf(data: Data, code: string): number {
  return data.currencies.find(c => c.code === code)?.rate || 1
}

/** Перевод суммы между валютами через доллар по курсам пользователя. */
export function convert(data: Data, amount: number, from: string, to: string): number {
  if (from === to)
    return amount
  return (amount / rateOf(data, from)) * rateOf(data, to)
}

export function accountOf(data: Data, id: string | undefined): Account | undefined {
  return data.accounts.find(a => a.id === id)
}

export function balance(data: Data, accountId: string, excludeTxId?: string): number {
  let b = accountOf(data, accountId)?.initial ?? 0
  for (const t of data.txs) {
    if (t.id === excludeTxId)
      continue
    if (t.accountId === accountId)
      b += t.kind === 'income' ? t.amount : -t.amount
    if (t.kind === 'transfer' && t.toAccountId === accountId)
      b += t.toAmount ?? 0
  }
  return Math.round(b * 100) / 100
}

/** Сумма остатков группы счетов в валюте `to`. */
export function totalIn(data: Data, to: string, filter: (a: Account) => boolean = () => true): number {
  return data.accounts.filter(filter).reduce((s, a) => s + convert(data, balance(data, a.id), a.currency, to), 0)
}

/** Сумма операции в валюте `to` (для итогов и графиков). */
export function txIn(data: Data, t: Tx, to: string): number {
  return convert(data, t.amount, accountOf(data, t.accountId)?.currency ?? to, to)
}

export function sumKind(data: Data, txs: Tx[], kind: 'income' | 'expense', to: string): number {
  return txs.reduce((s, t) => t.kind === kind ? s + txIn(data, t, to) : s, 0)
}

/** Сколько за период отложено: переводы в копилки минус переводы из копилок. */
export function savedIn(data: Data, txs: Tx[], to: string): number {
  let s = 0
  for (const t of txs) {
    if (t.kind !== 'transfer')
      continue
    const from = accountOf(data, t.accountId)
    const dest = accountOf(data, t.toAccountId)
    if (!from || !dest || from.savings === dest.savings)
      continue
    s += dest.savings ? txIn(data, t, to) : -txIn(data, t, to)
  }
  return s
}

export function byCategory(data: Data, txs: Tx[], kind: 'income' | 'expense', to: string): { name: string, value: number }[] {
  const map = new Map<string, number>()
  for (const t of txs) {
    if (t.kind === kind)
      map.set(t.category, (map.get(t.category) ?? 0) + txIn(data, t, to))
  }
  return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

// ---------- Даты ----------

export function monthKey(date: string): string {
  return date.slice(0, 7)
}

export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function sortTxs(txs: Tx[]): Tx[] {
  return [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}
