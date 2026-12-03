export const CURRENCIES = [
  { code: 'RUB', label: 'Рубль ₽' },
  { code: 'USD', label: 'Доллар $' },
  { code: 'EUR', label: 'Евро €' },
  { code: 'UAH', label: 'Гривна ₴' },
  { code: 'BYN', label: 'Бел. рубль Br' },
  { code: 'KZT', label: 'Тенге ₸' },
  { code: 'UZS', label: 'Сум' },
  { code: 'GEL', label: 'Лари ₾' },
  { code: 'TRY', label: 'Лира ₺' },
]

const cache = new Map<string, Intl.NumberFormat>()

function fmt(currency: string, signed: boolean) {
  const key = `${currency}|${signed}`
  let f = cache.get(key)
  if (!f) {
    try {
      f = new Intl.NumberFormat('ru-RU', { style: 'currency', currency, maximumFractionDigits: 2, minimumFractionDigits: 0, signDisplay: signed ? 'exceptZero' : 'auto' })
    }
    catch {
      f = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, signDisplay: signed ? 'exceptZero' : 'auto' })
    }
    cache.set(key, f)
  }
  return f
}

export function money(value: number, currency: string, signed = false): string {
  return fmt(currency, signed).format(value)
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

/** Устойчивый цвет категории по её имени. */
const PALETTE = ['#6366f1', '#f97316', '#14b8a6', '#ec4899', '#eab308', '#0ea5e9', '#8b5cf6', '#ef4444', '#64748b']
export function colorFor(name: string, index?: number): string {
  if (index !== undefined)
    return PALETTE[index % PALETTE.length]
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}
