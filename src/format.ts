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

/** Короткая запись для графиков: 12,3 тыс. */
export function moneyShort(value: number): string {
  return new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const s = new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function monthShort(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')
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

/** Разбирает ввод суммы: «1 250,50» → 1250.5 */
export function parseAmount(s: string): number {
  const n = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : Number.NaN
}

/** Цвет категории по её месту в списке: соседние категории не совпадают по цвету. */
export function categoryColor(data: Data, id: string): string {
  const c = data.categories.find(x => x.id === id)
  if (!c)
    return '#8a8a85'
  return colorFor(id, data.categories.filter(x => x.kind === c.kind).indexOf(c))
}

/** Устойчивый цвет по строке. */
// Приглушённые тона одной светлоты: читаются и на светлой, и на тёмной теме
const PALETTE = ['#4f6bd8', '#d07a2d', '#2f9c8f', '#b5527f', '#b0912a', '#6b8e3d', '#7a5bc7', '#3e8fb8', '#8a6e5a', '#6b7280']
export function colorFor(name: string, index?: number): string {
  if (index !== undefined)
    return PALETTE[index % PALETTE.length]
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}
