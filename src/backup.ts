/**
 * Напоминание о резервной копии: если синхронизация не включена, данные живут только в этом браузере
 * (на iPhone удаление значка с рабочего стола стирает их). Время последней копии — в localStorage.
 */
import type { Data } from './store'

const AT = 'money-tracker:backup-at'
const DAYS = 7 * 24 * 60 * 60 * 1000

const read = () => Number(localStorage.getItem(AT)) || 0

/** Копия сохранена (или пользователь отложил напоминание) — следующее через неделю. */
export function markBackup() {
  try {
    localStorage.setItem(AT, String(Date.now()))
  }
  catch {}
}

export function backupDue(data: Data): boolean {
  try {
    if (data.txs.length === 0)
      return false
    // первый раз отсчёт только начинается — не пугаем сразу после первых операций
    if (!read()) {
      markBackup()
      return false
    }
    return Date.now() - read() > DAYS
  }
  catch {
    return false
  }
}
