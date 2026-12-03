import type { ChangeEvent, ReactNode } from 'react'
import type { Currency, Store } from '../store'
import type { PageProps } from './shared'
import { lazy, Suspense, useRef, useState } from 'react'
import { CategoryEditor } from '../components/Categories'
import { IconDownload, IconPhone, IconShare, IconTrash, IconUpload } from '../components/Icons'
import { Sheet } from '../components/Sheet'
import { formatRate } from '../format'
import { useInstall } from '../hooks'
import { parseData, todayISO } from '../store'
import { Actions, Button, Card, cardPad, cn, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Suffix } from '../ui'

// Разбор xlsx нужен редко — грузим отдельным куском
const ImportSheet = lazy(() => import('../components/ImportSheet').then(m => ({ default: m.ImportSheet })))

interface CurrencyDraft { old?: string, code: string, symbol: string, name: string, rate: string }

function CurrencySheet({ store, draft, onClose }: { store: Store, draft: CurrencyDraft, onClose: () => void }) {
  const { data } = store
  const [d, setD] = useState(draft)
  const [error, setError] = useState('')
  const isUSD = d.old === 'USD'
  const usedBy = d.old ? data.accounts.filter(a => a.currency === d.old) : []
  const locked = !!d.old && !isUSD && (usedBy.length > 0 || data.mainCurrency === d.old)
  const rate = Number(d.rate.replace(/\s/g, '').replace(',', '.'))
  const set = (patch: Partial<CurrencyDraft>) => {
    setD({ ...d, ...patch })
    setError('')
  }

  return (
    <Sheet title={d.old ? 'Валюта' : 'Новая валюта'} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          const code = d.code.trim().toUpperCase()
          if (!code)
            return setError('Введите код валюты')
          if (code !== d.old && data.currencies.some(c => c.code === code))
            return setError('Такая валюта уже есть')
          if (!isUSD && !(rate > 0))
            return setError('Введите курс больше нуля')
          const c: Currency = { code, symbol: d.symbol.trim() || code, name: d.name.trim() || code, rate: isUSD ? 1 : rate }
          store.saveCurrency(c, d.old)
          onClose()
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Знак">
            <input className={inputCls} maxLength={5} value={d.symbol} onChange={e => set({ symbol: e.target.value })} placeholder="руб." autoFocus={!d.old} />
          </Field>
          <Field label="Код">
            <input className={inputCls} maxLength={6} value={d.code} onChange={e => set({ code: e.target.value.toUpperCase().replace(/\s/g, '') })} placeholder="PRB" disabled={isUSD} />
          </Field>
        </div>
        <Field label="Название">
          <input className={inputCls} maxLength={40} value={d.name} onChange={e => set({ name: e.target.value })} placeholder="Например, «Рубль ПМР»" />
        </Field>
        {isUSD
          ? <Muted>Доллар — опорная валюта: курсы остальных задаются относительно него.</Muted>
          : (
              <Field label="Курс: сколько дают за 1 $" hint={rate > 0 ? `1 ${d.symbol || d.code} = ${formatRate(1 / rate)} $` : undefined}>
                <Suffix suffix={d.symbol || d.code || '?'}>
                  <input className={cn(inputCls, 'pr-16')} inputMode="decimal" value={d.rate} onChange={e => set({ rate: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="16,1" />
                </Suffix>
              </Field>
            )}
        {error && <ErrorText>{error}</ErrorText>}
        <Actions>
          {d.old && !isUSD && (
            <Button
              variant="danger"
              disabled={locked}
              onClick={() => {
                if (confirm('Удалить валюту?')) {
                  store.deleteCurrency(d.old!)
                  onClose()
                }
              }}
            >
              Удалить
            </Button>
          )}
          <Button type="submit" variant="primary">Сохранить</Button>
        </Actions>
        {locked && (
          <Muted>
            Удалить нельзя:
            {' '}
            {data.mainCurrency === d.old ? 'это основная валюта' : `используется в счетах: ${usedBy.map(a => a.name).join(', ')}`}
          </Muted>
        )}
      </form>
    </Sheet>
  )
}

/** Карточка с иконкой слева: установка, импорт. */
function IconCard({ icon, title, children }: { icon: ReactNode, title: string, children: ReactNode }) {
  return (
    <Card className={cn(cardPad, 'flex gap-4')}>
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {children}
      </div>
    </Card>
  )
}

export default function SettingsPage({ store, setView }: PageProps) {
  const { data } = store
  const install = useInstall()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [cur, setCur] = useState<CurrencyDraft | null>(null)
  const [importing, setImporting] = useState(false)

  const exportData = async () => {
    const name = `money-tracker-${todayISO()}.json`
    const file = new File([JSON.stringify(data)], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        return
      }
      catch (e) {
        if ((e as Error).name === 'AbortError')
          return
      }
    }
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importData = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f)
      return
    try {
      const next = parseData(JSON.parse(await f.text()))
      if (!confirm(`Заменить текущие данные? В файле ${next.txs.length} операций и ${next.accounts.length} счетов.`))
        return
      store.replace(next)
      setMsg('Данные загружены')
    }
    catch (err) {
      setMsg(`Не получилось: ${(err as Error).message}`)
    }
  }

  return (
    <>
      {!install.installed && (
        <IconCard icon={<IconPhone />} title="Установить на рабочий стол">
          {install.canPrompt
            ? <Button variant="primary" onClick={install.prompt}>Установить приложение</Button>
            : install.isIOS
              ? (
                  <Muted>
                    В Safari нажмите
                    {' '}
                    <span className="inline-block align-middle"><IconShare /></span>
                    {' '}
                    «Поделиться», затем «На экран „Домой“».
                  </Muted>
                )
              : <Muted>Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».</Muted>}
        </IconCard>
      )}

      <Card className={cardPad}>
        <Field label={<span className="text-base font-semibold text-fg">Основная валюта</span>} hint="В ней считаются итоги и графики. Новые счета создаются в ней.">
          <select
            className={cn(inputCls, 'mt-1.5')}
            value={data.mainCurrency}
            onChange={(e) => {
              const code = e.target.value
              store.update(d => ({ ...d, mainCurrency: code }))
              setView(code)
            }}
          >
            {data.currencies.map(c => <option key={c.code} value={c.code}>{`${c.symbol} — ${c.name}`}</option>)}
          </select>
        </Field>
      </Card>

      <Card className={cardPad}>
        <SectionTitle action={<LinkButton onClick={() => setCur({ code: '', symbol: '', name: '', rate: '' })}>Добавить</LinkButton>}>
          Валюты и курсы
        </SectionTitle>
        <Muted className="mb-2">Курс — сколько единиц валюты за 1 $. Нажмите на валюту, чтобы поменять курс или знак.</Muted>
        <ul className="-mx-2 flex flex-col">
          {data.currencies.map(c => (
            <li key={c.code} className="border-line not-first:border-t">
              <button
                type="button"
                className="flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors active:bg-surface-2"
                onClick={() => setCur({ old: c.code, code: c.code, symbol: c.symbol, name: c.name, rate: String(c.rate).replace('.', ',') })}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-sm font-semibold">{c.symbol}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{c.name}</span>
                  <span className="text-xs text-muted">
                    {c.code}
                    {c.code === data.mainCurrency && ' · основная'}
                  </span>
                </span>
                <span className="text-sm whitespace-nowrap text-muted tabular-nums">
                  {c.code === 'USD' ? 'опорная' : `1 $ = ${formatRate(c.rate)} ${c.symbol}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <IconCard icon={<IconUpload />} title="Импорт из «Умного счёта»">
        <Muted>Перенесите историю из таблицы Excel: счета, категории, переводы.</Muted>
        <Button className="self-start" onClick={() => setImporting(true)}>Загрузить таблицу .xlsx</Button>
      </IconCard>

      <div className="grid gap-4 md:grid-cols-2">
        <CategoryEditor store={store} kind="expense" title="Категории расходов" />
        <CategoryEditor store={store} kind="income" title="Категории доходов" />
      </div>

      <Card className={cn(cardPad, 'flex flex-col gap-3')}>
        <h2 className="text-base font-semibold">Данные</h2>
        <Muted>
          Всё хранится только в этом браузере (IndexedDB), на сервер ничего не отправляется.
          Чтобы перенести данные на другое устройство или сделать резервную копию — сохраните файл и загрузите его там.
        </Muted>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button onClick={exportData}>
            <IconDownload />
            Сохранить копию
          </Button>
          <Button onClick={() => fileRef.current?.click()}>
            <IconUpload />
            Загрузить из файла
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} />
        </div>
        {msg && <p className="text-sm" role="status">{msg}</p>}
        <Button
          variant="danger"
          onClick={() => {
            if (confirm('Удалить все операции, счета и валюты? Это нельзя отменить.'))
              store.reset()
          }}
        >
          <IconTrash />
          Стереть все данные
        </Button>
      </Card>

      {importing && (
        <Suspense fallback={null}>
          <ImportSheet store={store} onClose={() => setImporting(false)} />
        </Suspense>
      )}
      {cur && <CurrencySheet store={store} draft={cur} onClose={() => setCur(null)} />}
    </>
  )
}
