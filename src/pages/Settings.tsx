import type { ChangeEvent, ReactNode } from 'react'
import type { Currency, Store } from '../store'
import type { PageProps } from './shared'
import { lazy, Suspense, useRef, useState } from 'react'
import { CategoryEditor } from '../components/Categories'
import { IconArrowDown, IconArrowUp, IconChevronRight, IconCloud, IconCoins, IconDatabase, IconDownload, IconPhone, IconPlan, IconShare, IconSheet, IconTrash, IconUpload } from '../components/Icons'
import { markBackup } from '../backup'
import { useConfirm } from '../components/Confirm'
import { Sheet } from '../components/Sheet'
import { dateTitle, formatRate } from '../format'
import { useInstall } from '../hooks'
import { EPOCH, monthKey, parseData, todayISO } from '../store'
import { useSync } from '../sync/engine'
import { planAt, sharesText } from '../budget'
import { BudgetPage } from './BudgetPage'
import { isSettingsPage, SETTINGS_PAGES } from './settingsPages'
import { SyncPage } from './SyncPage'
import { Actions, Button, Card, cardPad, cn, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Suffix } from '../ui'

// Разбор xlsx нужен редко — грузим отдельным куском
const ImportSheet = lazy(() => import('../components/ImportSheet').then(m => ({ default: m.ImportSheet })))

interface CurrencyDraft { old?: string, code: string, symbol: string, name: string, rate: string }

function CurrencySheet({ store, draft, onClose }: { store: Store, draft: CurrencyDraft, onClose: () => void }) {
  const { data } = store
  const [d, setD] = useState(draft)
  const [error, setError] = useState('')
  const [ask, confirmEl] = useConfirm()
  const isUSD = d.old === 'USD'
  const usedBy = d.old ? data.accounts.filter(a => a.currency === d.old) : []
  const locked = !!d.old && !isUSD && (usedBy.length > 0 || data.mainCurrency === d.old)
  const rate = Number(d.rate.replace(/\s/g, '').replace(',', '.'))
  const prev = d.old ? data.currencies.find(c => c.code === d.old) : undefined
  // новый курс действует с даты (по умолчанию сегодня); операции до неё остаются по прежнему курсу
  const [from, setFrom] = useState(todayISO())
  const rateChanged = !!prev && !isUSD && rate > 0 && rate !== prev.rate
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
          store.saveCurrency(c, d.old, rateChanged ? from || todayISO() : undefined)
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
        {rateChanged && (
          <Field label="Новый курс действует с" hint="Операции до этой даты останутся по прежнему курсу — старые итоги и графики не изменятся.">
            <input className={inputCls} type="date" value={from} max={todayISO()} onChange={e => setFrom(e.target.value)} />
          </Field>
        )}
        {prev?.history && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-muted">История курса</span>
            <ul className="flex flex-col rounded-md border border-line text-sm">
              {[...prev.history].reverse().map(p => (
                <li key={p.from} className="flex justify-between gap-3 border-line px-3 py-2 not-first:border-t">
                  <span className="text-muted">{p.from === EPOCH ? 'раньше' : `с ${dateTitle(p.from)}`}</span>
                  <span className="tabular-nums">{`1 $ = ${formatRate(p.rate)} ${prev.symbol}`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <ErrorText>{error}</ErrorText>}
        <Actions>
          {d.old && !isUSD && (
            <Button
              variant="danger"
              disabled={locked}
              onClick={async () => {
                if (await ask({ title: `Удалить «${d.name || d.code}»?`, action: 'Удалить' })) {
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
      {confirmEl}
    </Sheet>
  )
}

const rowCls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors active:bg-surface-2 hover:bg-surface-2'

/** Строка меню настроек: иконка, название, значение справа, стрелка. */
function MenuRow({ icon, title, value, href, onClick }: { icon: ReactNode, title: string, value?: ReactNode, href?: string, onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {value != null && <span className="shrink-0 text-sm text-muted tabular-nums">{value}</span>}
      <span className="shrink-0 text-muted"><IconChevronRight /></span>
    </>
  )
  return (
    <li className="border-line not-first:border-t">
      {href ? <a href={href} className={rowCls}>{inner}</a> : <button type="button" onClick={onClick} className={rowCls}>{inner}</button>}
    </li>
  )
}

function Menu({ children }: { children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <ul className="flex flex-col">{children}</ul>
    </Card>
  )
}

function Install() {
  const install = useInstall()
  return (
    <Card className={cn(cardPad, 'flex flex-col gap-3')}>
      {install.installed
        ? <Muted>Приложение уже установлено.</Muted>
        : install.canPrompt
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
    </Card>
  )
}

function Currencies({ store, setView }: { store: Store, setView: (code: string) => void }) {
  const { data } = store
  const [cur, setCur] = useState<CurrencyDraft | null>(null)
  return (
    <>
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
          Курсы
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
      {cur && <CurrencySheet store={store} draft={cur} onClose={() => setCur(null)} />}
    </>
  )
}

function DataPage({ store }: { store: Store }) {
  const { data } = store
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [ask, confirmEl] = useConfirm()

  const exportData = async () => {
    const name = `money-tracker-${todayISO()}.json`
    const file = new File([JSON.stringify(data)], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        markBackup()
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
    markBackup()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importData = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f)
      return
    try {
      const next = parseData(JSON.parse(await f.text()))
      if (!await ask({ title: 'Заменить данные из файла?', text: `В файле ${next.txs.length} операций и ${next.accounts.length} счетов. Всё, что сейчас в приложении, заменится.`, action: 'Заменить' }))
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
      <Card className={cn(cardPad, 'flex flex-col gap-3')}>
        <h2 className="text-base font-semibold">Копия в файле</h2>
        <Muted>
          Файл с данными можно сохранить в «Файлы», облако или отправить себе — и загрузить на другом устройстве.
          Без синхронизации это единственная копия вне браузера.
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
      </Card>
      <Card className={cn(cardPad, 'flex flex-col gap-3')}>
        <h2 className="text-base font-semibold">Стереть всё</h2>
        <Muted>Удалит операции, счета, категории и валюты на этом устройстве. Сначала сохраните копию.</Muted>
        <Button
          variant="danger"
          onClick={async () => {
            if (await ask({ title: 'Стереть все данные?', text: 'Удалятся операции, счета, категории и валюты на этом устройстве. Это нельзя отменить.', action: 'Стереть' }))
              store.reset()
          }}
        >
          <IconTrash />
          Стереть все данные
        </Button>
      </Card>
      {confirmEl}
    </>
  )
}

export default function SettingsPage({ store, month, setMonth, setView, sub }: PageProps) {
  const { data } = store
  const install = useInstall()
  const [importing, setImporting] = useState(false)
  const page = isSettingsPage(sub) ? sub : null
  const main = data.currencies.find(c => c.code === data.mainCurrency)
  const sync = useSync()
  const syncValue = sync.phase === 'ready' ? (sync.error ? 'Ошибка' : 'Вкл') : sync.phase === 'off' ? undefined : 'Выкл'
  const plan = planAt(data, monthKey(todayISO()))
  const count = (k: 'expense' | 'income') => data.categories.filter(c => c.kind === k).length

  if (page === 'install')
    return <Install />
  if (page === 'budget')
    return <BudgetPage store={store} month={month} setMonth={setMonth} />
  if (page === 'currencies')
    return <Currencies store={store} setView={setView} />
  if (page === 'expense' || page === 'income')
    return <CategoryEditor store={store} kind={page} title="Все категории" />
  if (page === 'data')
    return <DataPage store={store} />
  if (page === 'sync')
    return <SyncPage store={store} />

  const href = (p: keyof typeof SETTINGS_PAGES) => `#/settings/${p}`
  return (
    <>
      {!install.installed && (
        <Menu>
          <MenuRow icon={<IconPhone />} title="Установить приложение" href={href('install')} />
        </Menu>
      )}
      <Menu>
        <MenuRow icon={<IconPlan />} title={SETTINGS_PAGES.budget} value={plan ? sharesText(plan) : 'Выкл'} href={href('budget')} />
        <MenuRow icon={<IconCoins />} title={SETTINGS_PAGES.currencies} value={main?.symbol} href={href('currencies')} />
        <MenuRow icon={<IconArrowUp />} title={SETTINGS_PAGES.expense} value={count('expense')} href={href('expense')} />
        <MenuRow icon={<IconArrowDown />} title={SETTINGS_PAGES.income} value={count('income')} href={href('income')} />
      </Menu>
      <Menu>
        <MenuRow icon={<IconSheet />} title="Импорт из «Умного счёта»" onClick={() => setImporting(true)} />
        <MenuRow icon={<IconCloud />} title={SETTINGS_PAGES.sync} value={syncValue} href={href('sync')} />
        <MenuRow icon={<IconDatabase />} title={SETTINGS_PAGES.data} href={href('data')} />
      </Menu>

      {importing && (
        <Suspense fallback={null}>
          <ImportSheet store={store} onClose={() => setImporting(false)} />
        </Suspense>
      )}
    </>
  )
}
