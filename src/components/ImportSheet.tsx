import type { AccountTarget, ImportPlan } from '../import/smart-account'
import type { Store } from '../store'
import { useRef, useState } from 'react'
import { formatRate } from '../format'
import { applyImport, defaultTargets, parseSmartAccount } from '../import/smart-account'
import { readXlsx } from '../import/xlsx'
import { Actions, Button, Check, ErrorText, inputCls } from '../ui'
import { IconUpload } from './Icons'
import { Sheet } from './Sheet'

const encodeTarget = (t: AccountTarget) => ('existing' in t ? `id:${t.existing}` : `new:${t.create}`)
function decodeTarget(v: string): AccountTarget {
  return v.startsWith('id:') ? { existing: v.slice(3) } : { create: v === 'new:savings' ? 'savings' : 'account' }
}

export function ImportSheet({ store, onClose }: { store: Store, onClose: () => void }) {
  const { data } = store
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [targets, setTargets] = useState<Record<string, AccountTarget>>({})
  const [fileRates, setFileRates] = useState(false)
  const [cleanup, setCleanup] = useState(true)
  const [done, setDone] = useState('')

  const pick = async (file: File | undefined) => {
    if (!file)
      return
    setBusy(true)
    setError('')
    try {
      const p = parseSmartAccount(await readXlsx(file))
      setPlan(p)
      setTargets(defaultTargets(data, p))
    }
    catch (e) {
      setError((e as Error).message || 'Не удалось прочитать файл')
    }
    finally {
      setBusy(false)
    }
  }

  // Курсы из файла в виде «1 $ = X»
  const usdMain = plan ? (plan.mainCode === 'USD' ? 1 : plan.mainPer.USD) : undefined
  const rates = plan && usdMain
    ? Object.keys(plan.mainPer).filter(c => c !== 'USD').map(c => ({ code: c, rate: usdMain / plan.mainPer[c] }))
    : []

  return (
    <Sheet title="Импорт из «Умного счёта»" onClose={onClose}>
      {done
        ? (
            <div className="flex flex-col gap-5">
              <p className="rounded-md bg-income/10 p-4 text-sm font-medium" role="status">{done}</p>
              <Button variant="primary" onClick={onClose}>Готово</Button>
            </div>
          )
        : !plan
            ? (
                <div className="flex flex-col gap-5">
                  <p className="text-muted">
                    Сделайте в «Умном счёте» экспорт в Excel (файл .xlsx), сохраните его в «Файлы» и выберите здесь.
                    Файл читается прямо на телефоне и никуда не отправляется.
                  </p>
                  <Button variant="primary" disabled={busy} onClick={() => fileRef.current?.click()}>
                    <IconUpload />
                    {busy ? 'Читаю файл…' : 'Выбрать файл .xlsx'}
                  </Button>
                  <input
                    ref={fileRef}
                    type="file"
                    hidden
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={(e) => {
                      pick(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  {error && <ErrorText>{error}</ErrorText>}
                </div>
              )
            : (
                <form
                  className="flex flex-col gap-5"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const r = applyImport(data, plan, targets, fileRates, cleanup)
                    store.replace(r.data)
                    const parts = [`Добавлено операций: ${r.added}`]
                    if (r.skipped)
                      parts.push(`уже были: ${r.skipped}`)
                    if (r.newAccounts)
                      parts.push(`новых счетов: ${r.newAccounts}`)
                    if (r.newCategories)
                      parts.push(`новых категорий: ${r.newCategories}`)
                    if (r.newCurrencies.length)
                      parts.push(`добавлены валюты: ${r.newCurrencies.join(', ')} — проверьте их знак и курс`)
                    setDone(`${parts.join(', ')}. В выгрузке нет начальных остатков — сверьте балансы счетов с «Умным счётом» и при необходимости задайте «Начальный остаток» в настройках счёта.`)
                  }}
                >
                  <div className="grid grid-cols-3 gap-2">
                    <span className="flex flex-col items-center rounded-md bg-surface-2 px-2 py-3">
                      <strong className="text-2xl font-semibold tabular-nums">{plan.stats.expense}</strong>
                      <span className="text-sm text-muted">расходов</span>
                    </span>
                    <span className="flex flex-col items-center rounded-md bg-surface-2 px-2 py-3">
                      <strong className="text-2xl font-semibold tabular-nums">{plan.stats.income}</strong>
                      <span className="text-sm text-muted">доходов</span>
                    </span>
                    <span className="flex flex-col items-center rounded-md bg-surface-2 px-2 py-3">
                      <strong className="text-2xl font-semibold tabular-nums">{plan.stats.transfer}</strong>
                      <span className="text-sm text-muted">переводов</span>
                    </span>
                  </div>
                  <p className="text-sm text-muted">
                    С
                    {' '}
                    {new Date(plan.from).toLocaleDateString('ru-RU')}
                    {' '}
                    по
                    {' '}
                    {new Date(plan.to).toLocaleDateString('ru-RU')}
                    . Повторный импорт того же файла не создаст дублей.
                  </p>

                  <fieldset className="flex min-w-0 flex-col">
                    <legend className="mb-2 text-sm text-muted">Счета из файла → куда записать</legend>
                    <div className="flex flex-col gap-3">
                      {plan.accounts.map(a => (
                        <label key={a.name} className="grid gap-1.5 sm:grid-cols-3 sm:items-center">
                          <span className="flex flex-col">
                            <strong>{a.name}</strong>
                            <span className="text-sm text-muted">
                              {a.currency}
                              {a.count ? ` · ${a.count} оп.` : ''}
                            </span>
                          </span>
                          <select
                            className={`${inputCls} sm:col-span-2`}
                            value={encodeTarget(targets[a.name])}
                            onChange={e => setTargets({ ...targets, [a.name]: decodeTarget(e.target.value) })}
                          >
                            <option value="new:account">Новый счёт «{a.name}»</option>
                            <option value="new:savings">Новая копилка «{a.name}»</option>
                            {data.accounts.filter(x => x.currency === a.currency).map(x => (
                              <option key={x.id} value={`id:${x.id}`}>В «{x.name}»</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {rates.length > 0 && (
                    <Check checked={fileRates} onChange={setFileRates}>
                      <span>
                        Взять курсы из файла:
                        {' '}
                        <span className="text-muted">{rates.map(r => `1 $ = ${formatRate(Math.round(r.rate * 100) / 100)} ${r.code}`).join(', ')}</span>
                      </span>
                    </Check>
                  )}
                  <Check checked={cleanup} onChange={setCleanup}>
                    Убрать пустые счета и категории (например, стандартные, которыми вы не пользовались)
                  </Check>
                  <p className="text-sm text-muted">Категории из файла добавятся в ваш список, их можно будет переименовать в настройках.</p>

                  <Actions>
                    <Button onClick={() => setPlan(null)}>Другой файл</Button>
                    <Button type="submit" variant="primary">Импортировать</Button>
                  </Actions>
                </form>
              )}
    </Sheet>
  )
}
