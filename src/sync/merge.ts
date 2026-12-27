import type { Category, Data } from '../store'
import { cleanTree } from '../store'

/** Сравнение по содержимому, порядок ключей не важен. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b)
    return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b)
    return false
  if (Array.isArray(a) !== Array.isArray(b))
    return false
  if (Array.isArray(a)) {
    const bb = b as unknown[]
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]))
  }
  const ka = Object.keys(a).filter(k => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b).filter(k => (b as Record<string, unknown>)[k] !== undefined)
  return ka.length === kb.length && ka.every(k => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * Решение по одной записи при трёхстороннем слиянии.
 * Изменилось только с одной стороны — берём эту сторону; с обеих — локальную;
 * правка против удаления — правку (данные не теряются молча).
 */
function pick<T>(base: T | undefined, local: T | undefined, remote: T | undefined): T | undefined {
  if (same(local, remote))
    return local
  if (same(local, base))
    return remote
  if (same(remote, base))
    return local
  return local ?? remote
}

function mergeList<T>(base: T[] | null, local: T[], remote: T[], key: (x: T) => string): T[] {
  const b = new Map((base ?? []).map(x => [key(x), x]))
  const l = new Map(local.map(x => [key(x), x]))
  const r = new Map(remote.map(x => [key(x), x]))
  const out: T[] = []
  const seen = new Set<string>()
  // порядок — как в облаке, новые локальные записи встают на свои места по локальному порядку
  const order = [...remote.map(key)]
  local.forEach((x, i) => {
    const k = key(x)
    if (r.has(k))
      return
    const prev = i > 0 ? key(local[i - 1]) : null
    const at = prev ? order.indexOf(prev) : -1
    order.splice(at + 1, 0, k)
  })
  for (const k of order) {
    if (seen.has(k))
      continue
    seen.add(k)
    // запись есть только в базе и с одной стороны — значит, с другой её удалили
    const v = pick(b.get(k), l.get(k), r.get(k))
    if (v !== undefined)
      out.push(v)
  }
  return out
}

const nameKey = (s: string) => s.trim().toLowerCase()

/**
 * Первое подключение: у двух устройств свои id даже у одинаковых категорий по умолчанию.
 * Счета и категории с тем же названием (и валютой/типом) считаем одними — переводим локальные id на облачные.
 */
function alignIds(local: Data, remote: Data): Data {
  const ids = new Map<string, string>()
  // «Еда» и «Софа · Еда» — разные категории, поэтому сравниваем вместе с родителем
  const catKey = (d: Data, c: Category) => `${c.kind}:${nameKey(d.categories.find(p => p.id === c.parentId)?.name ?? '')}/${nameKey(c.name)}`
  const cats = new Map(remote.categories.map(c => [catKey(remote, c), c.id]))
  for (const c of local.categories) {
    const id = cats.get(catKey(local, c))
    if (id && id !== c.id)
      ids.set(c.id, id)
  }
  const accs = new Map(remote.accounts.map(a => [`${a.currency}:${a.savings}:${nameKey(a.name)}`, a.id]))
  for (const a of local.accounts) {
    const id = accs.get(`${a.currency}:${a.savings}:${nameKey(a.name)}`)
    if (id && id !== a.id)
      ids.set(a.id, id)
  }
  if (!ids.size)
    return local
  const to = (id: string) => ids.get(id) ?? id
  return {
    ...local,
    categories: local.categories.filter(c => !ids.has(c.id)).map(c => (c.parentId ? { ...c, parentId: to(c.parentId) } : c)),
    accounts: local.accounts.filter(a => !ids.has(a.id)),
    defaultAccountId: to(local.defaultAccountId),
    txs: local.txs.map(t => ({ ...t, accountId: to(t.accountId), category: to(t.category), ...(t.toAccountId ? { toAccountId: to(t.toAccountId) } : {}) })),
  }
}

/**
 * Трёхстороннее слияние: base — последнее общее состояние, local — это устройство, remote — облако.
 * base = null — первое подключение: объединяем всё, при расхождении побеждает это устройство.
 */
export function merge(base: Data | null, local: Data, remote: Data): Data {
  if (!base)
    local = alignIds(local, remote)
  const scalar = <K extends 'mainCurrency' | 'defaultAccountId'>(k: K) => pick(base?.[k], local[k], remote[k]) ?? local[k]
  const merged: Data = {
    version: 3,
    currencies: mergeList(base?.currencies ?? null, local.currencies, remote.currencies, c => c.code),
    accounts: mergeList(base?.accounts ?? null, local.accounts, remote.accounts, a => a.id),
    categories: cleanTree(mergeList(base?.categories ?? null, local.categories, remote.categories, c => c.id)),
    txs: mergeList(base?.txs ?? null, local.txs, remote.txs, t => t.id),
    budgets: mergeList(base?.budgets ?? null, local.budgets, remote.budgets, p => p.from).sort((a, b) => a.from.localeCompare(b.from)),
    mainCurrency: scalar('mainCurrency'),
    defaultAccountId: scalar('defaultAccountId'),
  }
  // ссылки не должны указывать в пустоту
  if (!merged.currencies.some(c => c.code === merged.mainCurrency))
    merged.mainCurrency = merged.currencies[0]?.code ?? 'USD'
  if (merged.defaultAccountId && !merged.accounts.some(a => a.id === merged.defaultAccountId))
    merged.defaultAccountId = merged.accounts.find(a => !a.savings)?.id ?? ''
  return merged
}

/**
 * Облако записала прежняя версия приложения: она не знает о планах и подкатегориях и теряет их.
 * Возвращаем их из общей базы, иначе слияние приняло бы пропажу за удаление.
 */
export function restoreLost(remote: Data, base: Data | null): Data {
  if (!base)
    return remote
  const old = new Map(base.categories.map(c => [c.id, c]))
  return {
    ...remote,
    budgets: base.budgets,
    categories: cleanTree(remote.categories.map((c) => {
      const { parentId, bucket } = old.get(c.id) ?? {}
      return { ...c, ...(parentId ? { parentId } : {}), ...(bucket ? { bucket } : {}) }
    })),
  }
}

/** Выдаёт local, если слияние ничего не меняет, — так React не перерисовывает лишнего. */
export function mergeInto(base: Data | null, local: Data, remote: Data): Data {
  const m = merge(base, local, remote)
  return same(m, local) ? local : m
}
