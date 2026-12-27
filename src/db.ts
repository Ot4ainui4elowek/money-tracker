/**
 * Хранение в IndexedDB. Каждая сущность — отдельная запись в своём хранилище,
 * поэтому изменение одной операции пишет одну запись, а не весь набор данных.
 */
import type { Data } from './store'

const DB_NAME = 'money-tracker'
const DB_VERSION = 2
const LEGACY_KEY = 'money-tracker:v2'

type Coll = 'currencies' | 'accounts' | 'categories' | 'txs'
const KEYS: Record<Coll, string> = { currencies: 'code', accounts: 'id', categories: 'id', txs: 'id' }
const COLLS = Object.keys(KEYS) as Coll[]

/** Настройки и порядок списков (IndexedDB отдаёт записи по ключу, а порядок счетов и категорий важен). */
interface Meta {
  key: 'meta'
  mainCurrency: string
  defaultAccountId: string
  /** Планы месяца: их единицы, отдельное хранилище не нужно. Нет — данные прежней версии */
  budgets?: Data['budgets']
  order: Record<Exclude<Coll, 'txs'>, string[]>
}

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const c of COLLS) {
        if (!db.objectStoreNames.contains(c))
          db.createObjectStore(c, { keyPath: KEYS[c] })
      }
      if (!db.objectStoreNames.contains('meta'))
        db.createObjectStore('meta', { keyPath: 'key' })
      // v2: служебные значения (состояние синхронизации, ключ шифрования)
      if (!db.objectStoreNames.contains('kv'))
        db.createObjectStore('kv')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('База занята другой вкладкой'))
    // Safari иногда не отвечает на первое открытие базы — не ждём вечно
    setTimeout(() => reject(new Error('IndexedDB не ответила')), 4000)
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

const done = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = () => reject(tx.error)
  tx.onabort = () => reject(tx.error ?? new Error('Запись прервана'))
})

const all = <T>(store: IDBObjectStore) => new Promise<T[]>((resolve, reject) => {
  const r = store.getAll()
  r.onsuccess = () => resolve(r.result as T[])
  r.onerror = () => reject(r.error)
})

function metaOf(d: Data): Meta {
  return {
    key: 'meta',
    mainCurrency: d.mainCurrency,
    defaultAccountId: d.defaultAccountId,
    budgets: d.budgets,
    order: {
      currencies: d.currencies.map(c => c.code),
      accounts: d.accounts.map(a => a.id),
      categories: d.categories.map(c => c.id),
    },
  }
}

function sortBy<T>(items: T[], order: string[], key: (x: T) => string): T[] {
  const pos = new Map(order.map((k, i) => [k, i]))
  return [...items].sort((a, b) => (pos.get(key(a)) ?? 1e9) - (pos.get(key(b)) ?? 1e9))
}

/** Читает всё. Пустая база → null (тогда приложение создаёт данные по умолчанию или переносит старые). */
export async function loadData(): Promise<unknown | null> {
  const db = await open()
  const tx = db.transaction([...COLLS, 'meta'], 'readonly')
  const [currencies, accounts, categories, txs, metas] = await Promise.all([
    all<Data['currencies'][number]>(tx.objectStore('currencies')),
    all<Data['accounts'][number]>(tx.objectStore('accounts')),
    all<Data['categories'][number]>(tx.objectStore('categories')),
    all<Data['txs'][number]>(tx.objectStore('txs')),
    all<Meta>(tx.objectStore('meta')),
  ])
  const meta = metas[0]
  if (!meta)
    return null
  return {
    version: 3,
    mainCurrency: meta.mainCurrency,
    defaultAccountId: meta.defaultAccountId,
    currencies: sortBy(currencies, meta.order.currencies, c => c.code),
    accounts: sortBy(accounts, meta.order.accounts, a => a.id),
    categories: sortBy(categories, meta.order.categories, c => c.id),
    txs,
    budgets: meta.budgets,
  }
}

/**
 * Записывает разницу между prev и next одной транзакцией.
 * Неизменённые записи узнаются по ссылке: обновления состояния создают новые объекты только для изменённого.
 * prev = null — полная перезапись.
 */
export async function saveDiff(prev: Data | null, next: Data): Promise<void> {
  const db = await open()
  const tx = db.transaction([...COLLS, 'meta'], 'readwrite')
  for (const c of COLLS) {
    const store = tx.objectStore(c)
    const k = KEYS[c]
    const items = next[c] as unknown as Record<string, unknown>[]
    if (!prev) {
      store.clear()
      for (const it of items) store.put(it)
      continue
    }
    const old = prev[c] as unknown as Record<string, unknown>[]
    if (old === items)
      continue
    const oldMap = new Map(old.map(it => [it[k] as string, it]))
    for (const it of items) {
      if (oldMap.get(it[k] as string) !== it)
        store.put(it)
      oldMap.delete(it[k] as string)
    }
    for (const key of oldMap.keys()) store.delete(key)
  }
  tx.objectStore('meta').put(metaOf(next))
  await done(tx)
}

/** Данные из прежней версии (localStorage) — для разового переноса. */
export function readLegacy(): unknown | null {
  try {
    const s = localStorage.getItem(LEGACY_KEY)
    return s ? JSON.parse(s) : null
  }
  catch {
    return null
  }
}

export function clearLegacy() {
  try {
    localStorage.removeItem(LEGACY_KEY)
  }
  catch {}
}

/** Служебное значение по ключу (не входит в данные приложения и в резервную копию). */
export async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const r = db.transaction('kv', 'readonly').objectStore('kv').get(key)
    r.onsuccess = () => resolve(r.result as T | undefined)
    r.onerror = () => reject(r.error)
  })
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await open()
  const tx = db.transaction('kv', 'readwrite')
  if (value === undefined)
    tx.objectStore('kv').delete(key)
  else tx.objectStore('kv').put(value, key)
  await done(tx)
}
