import type { Data } from './store'

const nf = new Map<string, Intl.NumberFormat>()
function numFmt(signed: boolean) {
  const key = String(signed)
  let f = nf.get(key)
  if (!f) {
    f = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, minimumFractionDigits: 0, signDisplay: signed ? 'exceptZero' : 'auto' })
    nf.set(key, f)
  }
  return f
}

export function symbolOf(data: Data, code: string): string {
  return data.currencies.find(c => c.code === code)?.symbol || code
}

/** «1 250,5 $» — знак валюты из настроек пользователя. */
export function money(data: Data, value: number, code: string, signed = false): string {
  const v = Math.round(value * 100) / 100
  return `${numFmt(signed).format(Object.is(v, -0) ? 0 : v)}\u00A0${symbolOf(data, code)}`
}

export function formatRate(n: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 }).format(n)
}

export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const s = new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function dayTitle(date: string, today: string): string {
  if (date === today)
    return 'Сегодня'
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const yest = new Date()
  yest.setDate(yest.getDate() - 1)
  if (dt.toDateString() === yest.toDateString())
    return 'Вчера'
  return dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short', year: y === new Date().getFullYear() ? undefined : 'numeric' })
}

/** «3 декабря 2026» */
export function dateTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')
}

/** Разбирает ввод суммы: «1 250,50» → 1250.5 */
export function parseAmount(s: string): number {
  let t = s.replace(/\s/g, '')
  // «1.250,50» и «1,250.50»: дробная часть — после последнего разделителя, остальные — разряды
  const last = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'))
  if (last >= 0)
    t = `${t.slice(0, last).replace(/[.,]/g, '')}.${t.slice(last + 1)}`
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : Number.NaN
}

/**
 * Цвета категорий. Значения — в теме (--color-cat-*, свои для светлой и тёмной),
 * набор проверен на различимость, в т.ч. при нарушениях цветового зрения.
 */
export const CATEGORY_COLORS = [
  { key: 'blue', label: 'Синий' },
  { key: 'orange', label: 'Оранжевый' },
  { key: 'aqua', label: 'Бирюзовый' },
  { key: 'yellow', label: 'Жёлтый' },
  { key: 'magenta', label: 'Розовый' },
  { key: 'green', label: 'Зелёный' },
  { key: 'violet', label: 'Фиолетовый' },
  { key: 'red', label: 'Красный' },
] as const

export const REST_COLOR = 'var(--color-muted)'
export const colorVar = (key: string) => `var(--color-cat-${key})`
export const isColorKey = (k?: string) => !!k && CATEGORY_COLORS.some(c => c.key === k)

/** Цвет категории: выбранный пользователем, иначе по месту в списке (соседние не совпадают). */
export function categoryColor(data: Data, id: string): string {
  const c = data.categories.find(x => x.id === id)
  if (!c)
    return REST_COLOR
  if (isColorKey(c.color))
    return colorVar(c.color!)
  // подкатегория без своего цвета — цвета той, в которую входит
  if (c.parentId && data.categories.some(x => x.id === c.parentId && !x.parentId))
    return categoryColor(data, c.parentId)
  return colorFor(id, data.categories.filter(x => x.kind === c.kind).indexOf(c))
}

/** Цвет выбран вручную */
export const hasOwnColor = (data: Data, id: string) => isColorKey(data.categories.find(x => x.id === id)?.color)

/** Автоматический цвет: по номеру или устойчиво по строке. */
export function colorFor(name: string, index?: number): string {
  let i = index
  if (i === undefined) {
    let h = 0
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    i = h
  }
  return colorVar(CATEGORY_COLORS[i % CATEGORY_COLORS.length].key)
}
