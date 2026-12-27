import type { BudgetPlan, Bucket } from './budget'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseBudgets } from './budget'
import { clearLegacy, loadData, readLegacy, saveDiff } from './db'
import { guessIcon, stripEmoji } from './icons'

export type Kind = 'expense' | 'income' | 'transfer'

/** Валюта. rate — сколько единиц валюты дают за 1 доллар (у USD всегда 1), текущий курс. */
export interface Currency {
  code: string
  symbol: string
  name: string
  rate: number
  /**
   * Курсы по датам, по возрастанию from (YYYY-MM-DD). Операция считается по курсу на свою дату,
   * поэтому смена курса не сдвигает старые итоги. Нет истории — везде текущий rate.
   */
  history?: RatePoint[]
}

export interface RatePoint { from: string, rate: number }

/** Самая ранняя дата: курс, действовавший «всегда до» первой смены. */
export const EPOCH = '0000-01-01'

/**
 * Новый курс с даты from: прежний курс остаётся для операций до этой даты.
 * Одна дата — одна точка (повторная правка в тот же день заменяет её).
 */
export function withRate(c: Currency, rate: number, from: string): Currency {
  if (c.code === 'USD')
    return { ...c, rate: 1, history: undefined }
  const hist = c.history?.length ? [...c.history] : [{ from: EPOCH, rate: c.rate }]
  const i = hist.findIndex(p => p.from === from)
  if (i >= 0)
    hist[i] = { from, rate }
  else hist.push({ from, rate })
  hist.sort((a, b) => a.from.localeCompare(b.from))
  // соседние одинаковые курсы не нужны
  const clean = hist.filter((p, k) => k === 0 || p.rate !== hist[k - 1].rate)
  const current = rateAt(clean, todayISO()) ?? rate
  return { ...c, rate: current, history: clean.length > 1 ? clean : undefined }
}

function rateAt(hist: RatePoint[], date: string): number | undefined {
  let r: number | undefined
  for (const p of hist) {
    if (p.from <= date)
      r = p.rate
    else break
  }
  return r ?? hist[0]?.rate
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
  /** Цвет счёта (ключ из CATEGORY_COLORS): точка, а по настройке вида — фон и сумма */
  color?: string
  /** Как счёт выглядит на обзоре; нет — плитка по умолчанию */
  view?: AccountView
}

/** Вид счёта на обзоре — каждая часть настраивается отдельно. */
export interface AccountView {
  /** Не показывать на обзоре (в итоге учитывается) */
  hidden?: boolean
  /** Во всю строку, а не половину */
  wide?: boolean
  /** Размер суммы, от S до 3XL (md = M, по умолчанию) */
  size?: AccountSize
  /** Фон: нет, обычный, оттенок цвета счёта или заливка цветом */
  bg?: 'none' | 'plain' | 'tint' | 'solid'
  /** Рамка */
  border?: boolean
  /** Сумма цветом счёта */
  colorText?: boolean
  /** Цветная полоса по левому краю */
  accent?: boolean
  /** Иконка вместо цветной точки (ключ из icons.ts) */
  icon?: string
  /** Расположение: название над суммой, сумма сверху или в одну строку */
  layout?: 'stack' | 'amount-first' | 'row'
  /** Выравнивание (для строки не действует) */
  align?: 'start' | 'center' | 'end'
  /** Начертание суммы */
  weight?: 'bold' | 'light' | 'mono'
  /** Округление: точно, без копеек, в тысячах */
  round?: 'exact' | 'int' | 'k'
  /** Полоска прогресса к цели (у копилки с целью) */
  progress?: boolean
  /** График остатка за месяц */
  chart?: boolean
  /** Изменение остатка с начала месяца */
  delta?: boolean
  /** Сумма скрыта, пока не нажмёшь */
  privacy?: boolean
}

export const ACCOUNT_SIZES = ['sm', 'md', 'lg', 'xl', '2xl', '3xl'] as const
export type AccountSize = typeof ACCOUNT_SIZES[number]

/** Вид с подставленными значениями по умолчанию. */
export function viewOf(a: Account): Required<AccountView> {
  const v = a.view ?? {}
  return {
    hidden: !!v.hidden,
    wide: !!v.wide,
    size: v.size ?? 'md',
    bg: v.bg ?? (a.color ? 'tint' : 'plain'),
    border: v.border ?? true,
    colorText: !!v.colorText,
    accent: !!v.accent,
    icon: v.icon ?? '',
    layout: v.layout ?? 'stack',
    align: v.align ?? 'start',
    weight: v.weight ?? 'bold',
    round: v.round ?? 'exact',
    progress: !!v.progress,
    chart: !!v.chart,
    delta: !!v.delta,
    privacy: !!v.privacy,
  }
}

const VIEW_ENUMS: Record<string, readonly string[]> = {
  size: ACCOUNT_SIZES,
  bg: ['none', 'plain', 'tint', 'solid'],
  layout: ['stack', 'amount-first', 'row'],
  align: ['start', 'center', 'end'],
  weight: ['bold', 'light', 'mono'],
  round: ['exact', 'int', 'k'],
}
const VIEW_FLAGS = ['hidden', 'wide', 'border', 'colorText', 'accent', 'progress', 'chart', 'delta', 'privacy'] as const

function parseView(raw: Record<string, unknown>): AccountView | undefined {
  const v = (raw.view && typeof raw.view === 'object' ? raw.view : {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  // прежний формат: look = wide | hidden
  if (raw.look === 'wide')
    Object.assign(out, { wide: true, size: 'xl' })
  if (raw.look === 'hidden')
    out.hidden = true
  for (const k of VIEW_FLAGS) {
    if (typeof v[k] === 'boolean')
      out[k] = v[k]
  }
  for (const [k, allowed] of Object.entries(VIEW_ENUMS)) {
    if (allowed.includes(v[k] as string))
      out[k] = v[k]
  }
  if (typeof v.icon === 'string' && v.icon)
    out.icon = v.icon
  return Object.keys(out).length ? out as AccountView : undefined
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
  /** id категории (для expense/income) */
  category: string
  /** YYYY-MM-DD */
  date: string
  note: string
  createdAt: number
  /** «Серая» запись: меняет остаток счёта, но не входит в статистику (итоги месяца, графики) */
  excluded?: boolean
}

/** Категория хранится отдельно: переименование меняет все операции сразу. */
export interface Category {
  id: string
  name: string
  kind: 'expense' | 'income'
  /** Ключ иконки из набора icons.ts */
  icon: string
  /** Имя категории в импортированном файле — чтобы повторный импорт после переименования не создавал дубль */
  source?: string
  /** Цвет из набора CATEGORY_COLORS (format.ts); нет — подбирается автоматически */
  color?: string
  /** Категория, в которую входит эта («Софа» → «Еда»). Вложенность — один уровень */
  parentId?: string
  /** Группа в плане месяца (только расходы); нет — как у родителя или по иконке, см. budget.ts */
  bucket?: Bucket
}

export interface Data {
  version: 3
  currencies: Currency[]
  accounts: Account[]
  /** Основная валюта: в ней итоги и графики */
  mainCurrency: string
  /** Счёт, который подставляется в новую операцию */
  defaultAccountId: string
  txs: Tx[]
  categories: Category[]
  /** Планы месяца, по возрастанию from */
  budgets: BudgetPlan[]
}


const DEFAULT_CATEGORY_NAMES: Record<'expense' | 'income', [string, string][]> = {
  expense: [['Продукты', 'shopping-cart'], ['Кафе', 'utensils'], ['Транспорт', 'bus'], ['Жильё', 'house'], ['Связь', 'phone'], ['Здоровье', 'heart-pulse'], ['Одежда', 'shirt'], ['Развлечения', 'popcorn'], ['Подарки', 'gift'], ['Другое', 'other']],
  income: [['Зарплата', 'banknote'], ['Подработка', 'hand-coins'], ['Подарок', 'gift'], ['Кэшбэк', 'award'], ['Другое', 'other']],
}

function defaultCategories(): Category[] {
  return (['expense', 'income'] as const).flatMap(kind => DEFAULT_CATEGORY_NAMES[kind].map(([name, icon]) => ({ id: uid(), name, kind, icon })))
}

/** Категория без иконки (старые данные, импорт): иконка по эмодзи/названию, эмодзи из имени убираем. */
export function normalizeCategory(c: Omit<Category, 'icon'> & { icon?: string }): Category {
  if (c.icon)
    return c as Category
  const name = stripEmoji(c.name) || c.name
  return { ...c, name, icon: guessIcon(c.name), ...(name !== c.name && !c.source ? { source: c.name } : {}) }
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
    version: 3,
    currencies: structuredClone(DEFAULT_CURRENCIES),
    accounts: [main, { id: uid(), name: 'Подушка безопасности', currency: 'USD', savings: true, target: 0, initial: 0 }],
    mainCurrency: 'USD',
    defaultAccountId: main.id,
    txs: [],
    categories: defaultCategories(),
    budgets: [],
  }
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Проверяет и приводит к нужному виду данные из хранилища или файла импорта. */
export function parseData(raw: unknown): Data {
  if (!raw || typeof raw !== 'object')
    throw new Error('Файл не похож на данные приложения')
  const r = raw as Partial<Data>
  if ((r.version as number) !== 2 && r.version !== 3)
    throw new Error('Неизвестный формат файла')
  if (!Array.isArray(r.txs) || !Array.isArray(r.accounts) || !Array.isArray(r.currencies))
    throw new Error('Неизвестный формат файла')

  const currencies = r.currencies
    .filter(c => c && typeof c.code === 'string' && c.code.trim())
    .map((c) => {
      const history = c.code !== 'USD' && Array.isArray(c.history)
        ? c.history
            .filter(p => p && typeof p.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.from) && num(p.rate) > 0)
            .map(p => ({ from: p.from, rate: p.rate }))
            .sort((a, b) => a.from.localeCompare(b.from))
        : []
      return { code: c.code.trim(), symbol: String(c.symbol || c.code), name: String(c.name || c.code), rate: c.code === 'USD' ? 1 : num(c.rate, 1) || 1, ...(history.length > 1 ? { history } : {}) }
    })
  if (!currencies.some(c => c.code === 'USD'))
    currencies.unshift(DEFAULT_CURRENCIES[0])
  const codes = new Set(currencies.map(c => c.code))

  const accounts = r.accounts
    .filter(a => a && typeof a.name === 'string' && codes.has(a.currency))
    .map(a => ({
      id: String(a.id || uid()),
      name: a.name,
      currency: a.currency,
      savings: !!a.savings,
      target: num(a.target),
      initial: num(a.initial),
      ...(typeof a.color === 'string' && a.color ? { color: a.color } : {}),
      ...((v => (v ? { view: v } : {}))(parseView(a as unknown as Record<string, unknown>))),
    }))
  const ids = new Set(accounts.map(a => a.id))

  // Категории: v3 — список с id; v2 — имена по видам, в операциях хранились имена
  let categories: Category[] = []
  const byName = new Map<string, string>()
  if (Array.isArray(r.categories)) {
    categories = (r.categories as Category[])
      .filter(c => c && typeof c.name === 'string' && (c.kind === 'expense' || c.kind === 'income'))
      .map(c => normalizeCategory({ id: String(c.id || uid()), name: c.name, kind: c.kind, ...(typeof c.icon === 'string' && c.icon ? { icon: c.icon } : {}), ...(typeof c.source === 'string' ? { source: c.source } : {}), ...(typeof c.color === 'string' && c.color ? { color: c.color } : {}), ...(typeof c.parentId === 'string' && c.parentId ? { parentId: c.parentId } : {}), ...(c.bucket === 'need' || c.bucket === 'want' ? { bucket: c.bucket } : {}) }))
    categories = cleanTree(categories)
  }
  else if (r.categories && typeof r.categories === 'object') {
    const old = r.categories as { expense?: unknown[], income?: unknown[] }
    for (const kind of ['expense', 'income'] as const) {
      for (const name of old[kind] ?? []) {
        const c = normalizeCategory({ id: uid(), name: String(name), kind })
        categories.push(c)
        byName.set(`${kind}|${String(name)}`, c.id)
      }
    }
  }
  if (!categories.length)
    categories = defaultCategories()

  const kinds: Kind[] = ['expense', 'income', 'transfer']
  const txs = r.txs
    .filter(t => t && kinds.includes(t.kind) && ids.has(t.accountId) && Number.isFinite(t.amount)
      && typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
      && (t.kind !== 'transfer' || (ids.has(t.toAccountId ?? '') && Number.isFinite(t.toAmount))))
    .map((t) => {
      let category = String(t.category ?? '')
      if (t.kind !== 'transfer' && byName.size) {
        // v2: имя → id, неизвестное имя — новая категория
        const key = `${t.kind}|${category}`
        if (!byName.has(key)) {
          const c = normalizeCategory({ id: uid(), name: category || 'Другое', kind: t.kind as 'expense' | 'income' })
          categories.push(c)
          byName.set(key, c.id)
        }
        category = byName.get(key)!
      }
      return { ...t, category, id: String(t.id || uid()), note: String(t.note ?? ''), createdAt: num(t.createdAt, Date.now()), excluded: t.excluded === true ? true : undefined }
    })

  return {
    version: 3,
    currencies,
    accounts,
    mainCurrency: codes.has(r.mainCurrency ?? '') ? r.mainCurrency! : 'USD',
    defaultAccountId: ids.has(r.defaultAccountId ?? '') ? r.defaultAccountId! : accounts.find(a => !a.savings)?.id ?? '',
    txs,
    categories,
    budgets: parseBudgets(r.budgets),
  }
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item]
}

/**
 * Состояние приложения. Источник правды — память (React), IndexedDB — копия:
 * после каждого изменения пишется только разница (см. db.ts), запись идёт в очереди и не блокирует интерфейс.
 */
export function useStore() {
  const [data, setData] = useState<Data | null>(null)
  const saved = useRef<Data | null>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const channel = useRef<BroadcastChannel | null>(null)
  // Хранилище так и не открылось: работаем в памяти и НИЧЕГО не пишем,
  // иначе пустые данные по умолчанию затёрли бы настоящие, когда база снова ответит
  const offline = useRef(false)
  const [error, setError] = useState('')

  // Загрузка: IndexedDB → иначе перенос из localStorage → иначе данные по умолчанию
  const reload = useCallback(async (initial: boolean) => {
    try {
      // Safari иногда не открывает базу с первого раза — пробуем ещё пару раз
      let raw: unknown = null
      for (let attempt = 0; ; attempt++) {
        try {
          raw = await loadData()
          break
        }
        catch (e) {
          if (!initial || attempt >= 2)
            throw e
          await new Promise(r => setTimeout(r, 800))
        }
      }
      if (raw) {
        const d = parseData(raw)
        saved.current = d
        setData(d)
        return
      }
      if (!initial)
        return
      const legacy = readLegacy()
      let d = emptyData()
      if (legacy) {
        try {
          d = parseData(legacy)
        }
        catch {}
      }
      await saveDiff(null, d)
      clearLegacy()
      saved.current = d
      setData(d)
    }
    catch (e) {
      console.error('IndexedDB недоступна', e)
      if (!initial)
        return
      offline.current = true
      setError('Хранилище браузера не ответило. Показаны пустые данные, изменения не сохранятся — закройте и откройте приложение заново.')
      const d = emptyData()
      saved.current = d
      setData(d)
    }
  }, [])

  useEffect(() => {
    reload(true)
    navigator.storage?.persist?.().catch(() => {})
    // Изменения из другой вкладки
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel('money-tracker')
      ch.onmessage = () => reload(false)
      channel.current = ch
      return () => ch.close()
    }
  }, [reload])

  // Запись разницы после каждого изменения
  useEffect(() => {
    if (!data || data === saved.current || offline.current)
      return
    const prev = saved.current
    saved.current = data
    queue.current = queue.current
      .then(() => saveDiff(prev, data))
      .then(() => channel.current?.postMessage('changed'))
      .catch((e) => {
        console.error('Не удалось сохранить', e)
        setError('Не удалось сохранить изменения в хранилище браузера.')
      })
  }, [data])

  const update = useCallback((fn: (d: Data) => Data) => setData(d => (d ? fn(d) : d)), [])

  return useMemo(() => ({
    loading: !data,
    error,
    data: data ?? EMPTY,
    update,
    saveTx: (tx: Tx) => update(d => ({ ...d, txs: upsert(d.txs, tx) })),
    deleteTx: (id: string) => update(d => ({ ...d, txs: d.txs.filter(t => t.id !== id) })),
    saveAccount: (a: Account) => update(d => ({ ...d, accounts: upsert(d.accounts, a), defaultAccountId: d.defaultAccountId || (a.savings ? '' : a.id) })),
    /**
     * Удаляет счёт. С moveTo — остаток и все операции переходят на этот счёт, без — операции удаляются.
     * Операции в другой валюте пересчитываются по курсу на свою дату — итоги и графики не меняются.
     * Остаток — по текущему курсу или по rate (сколько единиц валюты нового счёта за 1 единицу старого).
     */
    deleteAccount: (id: string, moveTo?: string, rate?: number) => update((d) => {
      const from = accountOf(d, id)
      const to = moveTo ? accountOf(d, moveTo) : undefined
      let txs = d.txs.filter(t => t.accountId !== id && t.toAccountId !== id)
      let others = d.accounts.filter(a => a.id !== id)
      if (from && to) {
        // по курсу на дату операции: итоги и графики после переноса не меняются
        const conv = (n: number, date?: string) => Math.round(convert(d, n, from.currency, to.currency, date) * 100) / 100
        txs = d.txs.flatMap((t): Tx[] => {
          const out = t.accountId === id
          const into = t.kind === 'transfer' && t.toAccountId === id
          // перевод между удаляемым счётом и тем, куда переносим, — теперь перевод самому себе
          if ((out && t.toAccountId === to.id) || (into && t.accountId === to.id))
            return []
          if (out)
            return [{ ...t, accountId: to.id, amount: conv(t.amount, t.date) }]
          if (into)
            return [{ ...t, toAccountId: to.id, toAmount: conv(t.toAmount ?? 0, t.date) }]
          return [t]
        })
        // остаток должен сойтись: недостающее (переводы между двумя счетами, округление) — в начальный остаток
        const rest = balance(d, id)
        const before = balance(d, to.id) + (rate && rate > 0 ? Math.round(rest * rate * 100) / 100 : conv(rest))
        // остаток — по текущему курсу или по введённому курсу обмена
        const draft = { ...d, txs, accounts: others }
        const diff = Math.round((before - balance(draft, to.id)) * 100) / 100
        others = others.map(a => (a.id === to.id ? { ...a, initial: Math.round((a.initial + diff) * 100) / 100 } : a))
      }
      return {
        ...d,
        accounts: others,
        txs,
        defaultAccountId: d.defaultAccountId === id ? (to && !to.savings ? to.id : others.find(a => !a.savings)?.id ?? '') : d.defaultAccountId,
      }
    }),
    /** Сохраняет валюту. Изменённый курс действует с даты from (по умолчанию сегодня), прежний — до неё. */
    saveCurrency: (c: Currency, oldCode?: string, from?: string) => update((d) => {
      const code = oldCode ?? c.code
      const prev = d.currencies.find(x => x.code === code)
      let next: Currency = { ...c, history: prev?.history }
      if (prev && (prev.rate !== c.rate || from))
        next = withRate({ ...next, rate: prev.rate }, c.rate, from ?? todayISO())
      const currencies = prev ? d.currencies.map(x => x.code === code ? next : x) : [...d.currencies, next]
      // смена кода — переименовываем у счетов
      const rename = (x: string) => (oldCode && x === oldCode ? c.code : x)
      return {
        ...d,
        currencies,
        accounts: oldCode && oldCode !== c.code ? d.accounts.map(a => (a.currency === oldCode ? { ...a, currency: c.code } : a)) : d.accounts,
        mainCurrency: rename(d.mainCurrency),
      }
    }),
    deleteCurrency: (code: string) => update(d => ({ ...d, currencies: d.currencies.filter(c => c.code !== code) })),
    saveCategory: (c: Category) => update(d => ({ ...d, categories: upsert(d.categories, c) })),
    deleteCategory: (id: string) => update(d => ({ ...d, categories: d.categories.filter(c => c.id !== id) })),
    /** Пересчёт: факт по счетам → разница уходит в расход или доход «Пересчёт» */
    recount: (actual: Record<string, number>, date: string, counted: boolean) => update(d => applyRecount(d, actual, date, counted)),
    replace: (d: Data) => setData(d),
    reset: () => setData(emptyData()),
  }), [data, error, update])
}

export const RECOUNT_CATEGORY = { expense: 'recount-expense', income: 'recount-income' } as const

/** Операция создана пересчётом денег */
export const isRecount = (t: Tx) => t.kind !== 'transfer' && t.category === RECOUNT_CATEGORY[t.kind]

/** Операция входит в статистику (не «серая») */
export const inStats = (t: Tx) => !t.excluded

/**
 * Пересчёт денег. actual — сколько на самом деле на каждом счёте (в валюте счёта).
 * Недостача становится расходом, излишек — доходом в категории «Пересчёт» (категорию можно переименовать).
 */
export function applyRecount(d: Data, actual: Record<string, number>, date: string, counted = false): Data {
  const txs: Tx[] = []
  const now = Date.now()
  for (const a of d.accounts) {
    const want = actual[a.id]
    if (want === undefined || !Number.isFinite(want))
      continue
    const diff = Math.round((want - balance(d, a.id)) * 100) / 100
    if (!diff)
      continue
    const kind = diff < 0 ? 'expense' : 'income'
    txs.push({ id: uid(), kind, accountId: a.id, amount: Math.abs(diff), category: RECOUNT_CATEGORY[kind], date, note: '', createdAt: now + txs.length, ...(counted ? {} : { excluded: true }) })
  }
  if (!txs.length)
    return d
  const categories = [...d.categories]
  for (const kind of ['expense', 'income'] as const) {
    if (txs.some(t => t.kind === kind) && !categories.some(c => c.id === RECOUNT_CATEGORY[kind]))
      categories.push({ id: RECOUNT_CATEGORY[kind], name: 'Пересчёт', kind, icon: 'scale' })
  }
  return { ...d, categories, txs: [...d.txs, ...txs] }
}

/** Заглушка на время загрузки (интерфейс в это время не показывается). */
const EMPTY: Data = { version: 3, currencies: [], accounts: [], mainCurrency: 'USD', defaultAccountId: '', txs: [], categories: [], budgets: [] }

export type Store = ReturnType<typeof useStore>

// ---------- Курсы и балансы ----------

/** Курс валюты (за 1 $): текущий или на дату date. */
export function rateOf(data: Data, code: string, date?: string): number {
  const c = data.currencies.find(x => x.code === code)
  if (!c)
    return 1
  return (date && c.history ? rateAt(c.history, date) : c.rate) || 1
}

/** Перевод суммы между валютами через доллар: по текущим курсам или по курсам на дату date. */
export function convert(data: Data, amount: number, from: string, to: string, date?: string): number {
  if (from === to)
    return amount
  return (amount / rateOf(data, from, date)) * rateOf(data, to, date)
}

export function accountOf(data: Data, id: string | undefined): Account | undefined {
  return data.accounts.find(a => a.id === id)
}

/** Как операция меняет остаток счёта. */
function effect(t: Tx, accountId: string): number {
  let d = 0
  if (t.accountId === accountId)
    d += t.kind === 'income' ? t.amount : -t.amount
  if (t.kind === 'transfer' && t.toAccountId === accountId)
    d += t.toAmount ?? 0
  return d
}

/**
 * Остаток на конец каждого дня с from по to включительно (даты ISO).
 * Первая точка — остаток на начало from, дальше по дню. Для графика и «изменения за месяц».
 */
export function balanceSeries(data: Data, accountId: string, from: string, to: string): number[] {
  let b = accountOf(data, accountId)?.initial ?? 0
  const byDay = new Map<string, number>()
  for (const t of data.txs) {
    const d = effect(t, accountId)
    if (!d)
      continue
    if (t.date < from)
      b += d
    else if (t.date <= to)
      byDay.set(t.date, (byDay.get(t.date) ?? 0) + d)
  }
  const out = [Math.round(b * 100) / 100]
  const day = new Date(`${from}T00:00:00Z`)
  const end = new Date(`${to}T00:00:00Z`)
  while (day <= end) {
    b += byDay.get(day.toISOString().slice(0, 10)) ?? 0
    out.push(Math.round(b * 100) / 100)
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return out
}

/**
 * Сколько пришло на счёт и ушло с него за период (переводы — тоже движение денег).
 * Пересчёт не учитывается: это поправка остатка, а не деньги, которые пришли или ушли.
 */
export function accountFlows(data: Data, accountId: string, from: string, to: string): { inc: number, out: number } {
  let inc = 0
  let out = 0
  for (const t of data.txs) {
    if (t.date < from || t.date > to || isRecount(t))
      continue
    const d = effect(t, accountId)
    if (d > 0)
      inc += d
    else out -= d
  }
  return { inc: Math.round(inc * 100) / 100, out: Math.round(out * 100) / 100 }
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

/** Сумма операции в валюте `to` по курсу на дату операции (для итогов и графиков). */
export function txIn(data: Data, t: Tx, to: string): number {
  return convert(data, t.amount, accountOf(data, t.accountId)?.currency ?? to, to, t.date)
}

export function sumKind(data: Data, txs: Tx[], kind: 'income' | 'expense', to: string): number {
  return txs.reduce((s, t) => t.kind === kind ? s + txIn(data, t, to) : s, 0)
}

/** Делает счёт копилкой или обычным. Копилка не может быть счётом для трат по умолчанию. */
export function withSavings(d: Data, id: string, savings: boolean): Data {
  const accounts = d.accounts.map(a => (a.id === id ? { ...a, savings } : a))
  const keep = accounts.some(a => a.id === d.defaultAccountId && !a.savings)
  return { ...d, accounts, defaultAccountId: keep ? d.defaultAccountId : accounts.find(a => !a.savings)?.id ?? '' }
}

/**
 * Отделяет от счёта копилку: amount переходит через начальные остатки, без операции,
 * поэтому общая сумма денег та же, а в статистике месяца ничего не появляется. Сам счёт становится обычным.
 */
export function splitSavings(d: Data, id: string, name: string, amount: number): Data {
  const from = accountOf(d, id)
  if (!from)
    return d
  const jar: Account = { id: uid(), name, currency: from.currency, savings: true, target: 0, initial: amount }
  const next = withSavings(d, id, false)
  return {
    ...next,
    accounts: next.accounts.flatMap(a => (a.id === id ? [{ ...a, initial: Math.round((a.initial - amount) * 100) / 100 }, jar] : [a])),
  }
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

export function categoryName(data: Data, id: string): string {
  return data.categories.find(c => c.id === id)?.name ?? 'Без категории'
}

/** Имя вместе с категорией, в которую она входит: «Софа · Еда». */
export function categoryPath(data: Data, id: string): string {
  const parent = data.categories.find(c => c.id === id)?.parentId
  return parent ? `${categoryName(data, parent)} · ${categoryName(data, id)}` : categoryName(data, id)
}

export const childrenOf = (data: Data, id: string): Category[] => data.categories.filter(c => c.parentId === id)

/** Категория верхнего уровня, к которой относится операция. */
export const rootOf = (data: Data, id: string): string => data.categories.find(c => c.id === id)?.parentId ?? id

/**
 * Вложенность — ровно один уровень: ссылка на пропавшую, чужого вида или вложенную категорию снимается
 * (такое бывает после слияния правок с двух устройств). Без нарушений возвращает тот же список.
 */
export function cleanTree(list: Category[]): Category[] {
  const byId = new Map(list.map(c => [c.id, c]))
  const ok = (c: Category) => {
    const p = byId.get(c.parentId!)
    return !!p && p.id !== c.id && p.kind === c.kind && !p.parentId
  }
  if (list.every(c => !c.parentId || ok(c)))
    return list
  return list.map((c) => {
    if (!c.parentId || ok(c))
      return c
    const { parentId: _, ...rest } = c
    return rest
  })
}

export interface CategorySum { key: string, name: string, value: number, parts: { key: string, name: string, value: number }[] }

/** Суммы по категориям верхнего уровня; parts — из чего сложились, если есть подкатегории. */
export function byCategory(data: Data, txs: Tx[], kind: 'income' | 'expense', to: string): CategorySum[] {
  const roots = new Map<string, Map<string, number>>()
  for (const t of txs) {
    if (t.kind !== kind)
      continue
    const root = rootOf(data, t.category)
    const subs = roots.get(root) ?? new Map<string, number>()
    subs.set(t.category, (subs.get(t.category) ?? 0) + txIn(data, t, to))
    roots.set(root, subs)
  }
  const desc = (a: { value: number }, b: { value: number }) => b.value - a.value
  return [...roots].map(([key, subs]) => ({
    key,
    name: categoryName(data, key),
    value: [...subs.values()].reduce((s, v) => s + v, 0),
    // записанное на саму категорию, без подкатегории, — отдельной строкой «Общее»
    parts: subs.size > 1 || !subs.has(key)
      ? [...subs].map(([id, value]) => ({ key: id, name: id === key ? 'Общее' : categoryName(data, id), value })).sort(desc)
      : [],
  })).sort(desc)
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
