import { useCallback, useEffect, useState } from 'react'

export type Kind = 'expense' | 'income' | 'saving'

/** Одна операция. Для `saving`: amount > 0 — отложили в копилку, < 0 — забрали из неё. */
export interface Tx {
  id: string
  kind: Kind
  amount: number
  /** Категория (для expense/income) или id копилки (для saving) */
  category: string
  /** YYYY-MM-DD */
  date: string
  note: string
  createdAt: number
}

/** Копилка — куда откладываем деньги. */
export interface Jar {
  id: string
  name: string
  /** Цель, 0 — без цели */
  target: number
}

export interface Data {
  version: 1
  currency: string
  txs: Tx[]
  jars: Jar[]
  categories: { expense: string[], income: string[] }
}

const KEY = 'money-tracker:v1'

export const DEFAULT_CATEGORIES = {
  expense: ['Продукты', 'Кафе', 'Транспорт', 'Жильё', 'Связь', 'Здоровье', 'Одежда', 'Развлечения', 'Подарки', 'Другое'],
  income: ['Зарплата', 'Подработка', 'Подарок', 'Кэшбэк', 'Другое'],
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function emptyData(): Data {
  return {
    version: 1,
    currency: 'RUB',
    txs: [],
    jars: [{ id: uid(), name: 'Подушка безопасности', target: 0 }],
    categories: structuredClone(DEFAULT_CATEGORIES),
  }
}

/** Проверяет и приводит к нужному виду данные из хранилища или файла импорта. */
export function parseData(raw: unknown): Data {
  if (!raw || typeof raw !== 'object')
    throw new Error('Файл не похож на данные приложения')
  const r = raw as Partial<Data>
  if (!Array.isArray(r.txs) || !Array.isArray(r.jars))
    throw new Error('В файле нет операций или копилок')
  const kinds: Kind[] = ['expense', 'income', 'saving']
  const txs = r.txs.filter((t): t is Tx =>
    !!t && kinds.includes(t.kind) && typeof t.amount === 'number' && Number.isFinite(t.amount)
    && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date))
    .map(t => ({ ...t, id: String(t.id || uid()), category: String(t.category ?? ''), note: String(t.note ?? ''), createdAt: Number(t.createdAt) || Date.now() }))
  const jars = r.jars.filter((j): j is Jar => !!j && typeof j.name === 'string')
    .map(j => ({ id: String(j.id || uid()), name: j.name, target: Number(j.target) || 0 }))
  const cats = r.categories
  return {
    version: 1,
    currency: typeof r.currency === 'string' ? r.currency : 'RUB',
    txs,
    jars,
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

  // Изменения из другой вкладки
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY)
        setData(load())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Просим браузер не удалять данные при нехватке места
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  const update = useCallback((fn: (d: Data) => Data) => setData(fn), [])

  const saveTx = useCallback((tx: Tx) => update(d => ({
    ...d,
    txs: d.txs.some(t => t.id === tx.id) ? d.txs.map(t => t.id === tx.id ? tx : t) : [...d.txs, tx],
  })), [update])

  const deleteTx = useCallback((id: string) => update(d => ({ ...d, txs: d.txs.filter(t => t.id !== id) })), [update])

  const saveJar = useCallback((jar: Jar) => update(d => ({
    ...d,
    jars: d.jars.some(j => j.id === jar.id) ? d.jars.map(j => j.id === jar.id ? jar : j) : [...d.jars, jar],
  })), [update])

  const deleteJar = useCallback((id: string) => update(d => ({
    ...d,
    jars: d.jars.filter(j => j.id !== id),
    txs: d.txs.filter(t => !(t.kind === 'saving' && t.category === id)),
  })), [update])

  return { data, update, saveTx, deleteTx, saveJar, deleteJar, replace: setData, reset: () => setData(emptyData()) }
}

export type Store = ReturnType<typeof useStore>

// ---------- Расчёты ----------

export function sumBy(txs: Tx[], kind: Kind): number {
  return txs.reduce((s, t) => t.kind === kind ? s + t.amount : s, 0)
}

/** Свободные деньги: доходы − расходы − отложенное. */
export function freeBalance(txs: Tx[]): number {
  return sumBy(txs, 'income') - sumBy(txs, 'expense') - sumBy(txs, 'saving')
}

export function jarBalance(txs: Tx[], jarId: string): number {
  return txs.reduce((s, t) => t.kind === 'saving' && t.category === jarId ? s + t.amount : s, 0)
}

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

export function byCategory(txs: Tx[], kind: Kind): { name: string, value: number }[] {
  const map = new Map<string, number>()
  for (const t of txs) {
    if (t.kind === kind)
      map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
  }
  return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

/** Сортировка: новые сверху. */
export function sortTxs(txs: Tx[]): Tx[] {
  return [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}
