import type { ComponentType, CSSProperties } from 'react'
import type { TxPreset } from './components/TxSheet'
import type { Route } from './hooks'
import type { PageProps } from './pages/shared'
import type { Tx } from './store'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { IconChevronLeft, IconHome, IconJar, IconList, IconPlus, IconSettings } from './components/Icons'
import { useOnline, useRoute } from './hooks'
import HomePage from './pages/Home'
import { isSettingsPage, SETTINGS_PAGES } from './pages/settingsPages'
import { categoryName, monthKey, rootOf, todayISO, useStore } from './store'
import { attach, notifyChange } from './sync/engine'
import { cn } from './ui'

// Обзор — в основном куске, остальные экраны и форма грузятся по требованию
const pages: Record<Route, ComponentType<PageProps>> = {
  home: HomePage,
  analytics: lazy(() => import('./pages/Analytics')),
  history: lazy(() => import('./pages/History')),
  accounts: lazy(() => import('./pages/Accounts')),
  settings: lazy(() => import('./pages/Settings')),
}
const TxSheet = lazy(() => import('./components/TxSheet').then(m => ({ default: m.TxSheet })))

const NAV: { id: Route, label: string, icon: ComponentType }[] = [
  { id: 'home', label: 'Обзор', icon: IconHome },
  { id: 'history', label: 'История', icon: IconList },
  { id: 'accounts', label: 'Счета', icon: IconJar },
  { id: 'settings', label: 'Настройки', icon: IconSettings },
]

const TITLES: Record<Route, string> = { home: 'Обзор', history: 'История', analytics: 'Аналитика', accounts: 'Счета', settings: 'Настройки' }

const OFFLINE = 'Без сети — всё работает'

type SheetState = { tx: Tx } | TxPreset | null

function Fab({ onClick, className }: { onClick: () => void, className?: string }) {
  return (
    <button type="button" aria-label="Добавить операцию" onClick={onClick} className={cn('grid place-items-center rounded-full bg-fg text-bg transition active:scale-90 *:transition-transform *:duration-300 active:*:rotate-90', className)}>
      <IconPlus />
    </button>
  )
}

export function App() {
  const store = useStore()
  const [route, go, sub, tail] = useRoute()
  const [month, setMonth] = useState(() => monthKey(todayISO()))
  const [sheet, setSheet] = useState<SheetState>(null)
  const online = useOnline()
  const [viewState, setView] = useState<string | null>(null)
  const { currencies, mainCurrency } = store.data
  const view = viewState && currencies.some(c => c.code === viewState) ? viewState : mainCurrency

  // Синхронизация читает и меняет данные через ссылку на последнее состояние
  const storeRef = useRef(store)
  useLayoutEffect(() => {
    storeRef.current = store
  })
  useEffect(() => attach({
    get: () => (storeRef.current.loading ? null : storeRef.current.data),
    apply: fn => storeRef.current.update(fn),
  }), [])
  useEffect(() => {
    if (!store.loading)
      notifyChange()
  }, [store.data, store.loading])

  const openTx = useCallback((tx: Tx) => setSheet({ tx }), [])
  const newTx = useCallback((opts: TxPreset) => setSheet(opts), [])
  const props: PageProps = useMemo(() => ({ store, month, setMonth, view, setView, openTx, newTx, sub, tail }), [store, month, view, openTx, newTx, sub, tail])

  const Page = pages[route]
  // Вложенные страницы: своё название и ссылка на уровень выше
  const cat = route === 'analytics' ? store.data.categories.find(c => c.id === sub) : undefined
  const subTitle = route === 'settings' && isSettingsPage(sub) ? SETTINGS_PAGES[sub] : cat ? categoryName(store.data, rootOf(store.data, cat.id)) : ''
  const back = cat
    ? { href: cat.kind === 'income' ? '#/analytics/income' : '#/analytics', label: TITLES.analytics }
    : route === 'analytics' ? { href: '#/', label: TITLES.home } : subTitle ? { href: '#/settings', label: TITLES.settings } : null
  const link = (n: typeof NAV[number], cls: string) => (
    <a
      key={n.id}
      href={n.id === 'home' ? '#/' : `#/${n.id}`}
      aria-current={route === n.id || (route === 'analytics' && n.id === 'home') ? 'page' : undefined}
      className={cls}
      onClick={(e) => {
        e.preventDefault()
        go(n.id)
      }}
    >
      <n.icon />
      <span>{n.label}</span>
    </a>
  )

  return (
    <div className="min-h-dvh lg:pl-60">
      {/* Боковое меню на широком экране */}
      <nav aria-label="Разделы" className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-line bg-surface p-4 lg:flex">
        <p className="mb-4 px-3 pt-2 text-lg font-semibold">Money Tracker</p>
        {NAV.map(n => link(n, 'flex h-11 items-center gap-3 rounded-md px-3 text-muted transition-colors hover:bg-surface-2 current:bg-surface-2 current:font-medium current:text-fg'))}
        <button type="button" onClick={() => setSheet({ kind: 'expense' })} className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-md bg-fg font-medium text-bg transition active:scale-98">
          <IconPlus />
          Операция
        </button>
      </nav>

      {/* --bar: высота закреплённой шапки, под неё встаёт прилипающий переключатель месяца (top-safe) */}
      <div className={cn('mx-auto flex w-full max-w-4xl flex-col px-4 md:px-6', !back && 'pt-safe')} style={{ '--bar': back ? '4rem' : '0rem' } as CSSProperties}>
        {back
          ? (
              <>
                <header className="pt-safe sticky top-0 z-30 -mx-4 border-b border-line bg-bg px-4 md:-mx-6 md:px-6">
                  <div className="flex h-16 items-center gap-3">
                    {/* боковые части равной ширины держат заголовок по центру; длинный сдвигается и обрезается */}
                    <div className="flex flex-1">
                      <a href={back.href} aria-label={`Назад: ${back.label}`} className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full border border-muted/50 bg-surface-2 pr-4 pl-2.5 font-medium whitespace-nowrap transition active:scale-95">
                        <IconChevronLeft />
                        {back.label}
                      </a>
                    </div>
                    <h1 className="min-w-0 truncate text-lg font-semibold">{subTitle || TITLES[route]}</h1>
                    <div className="flex-1" />
                  </div>
                </header>
                {!online && <p role="status" className="pt-3 text-center text-xs text-muted">{OFFLINE}</p>}
              </>
            )
          : (
              <header className="flex min-h-16 items-center justify-between gap-3 py-3">
                <h1 className="min-w-0 text-2xl font-semibold tracking-tight">{TITLES[route]}</h1>
                {!online && <span role="status" className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">{OFFLINE}</span>}
              </header>
            )}

        <main key={`${route}/${sub}/${tail}`} className={cn('flex animate-enter flex-col gap-6 pb-32 lg:pb-12', back && 'pt-4')}>
          {store.loading
            ? <div className="h-40 animate-pulse rounded-lg bg-surface-2" aria-label="Загрузка" />
            : (
                <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-surface-2" aria-label="Загрузка" />}>
                  <Page {...props} />
                </Suspense>
              )}
          {store.error && <p role="alert" className="text-sm text-expense">{store.error}</p>}
        </main>
      </div>

      {/* Нижняя панель на телефоне и планшете */}
      <nav aria-label="Разделы" className="pb-safe fixed inset-x-0 bottom-0 border-t border-line bg-surface lg:hidden">
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center">
          {NAV.slice(0, 2).map(n => link(n, tabCls))}
          <div className="grid place-items-center">
            <Fab className="size-12" onClick={() => setSheet({ kind: 'expense' })} />
          </div>
          {NAV.slice(2).map(n => link(n, tabCls))}
        </div>
      </nav>

      {sheet && !store.loading && (
        <Suspense fallback={null}>
          <TxSheet key={'tx' in sheet ? sheet.tx.id : 'new'} store={store} {...sheet} onClose={() => setSheet(null)} />
        </Suspense>
      )}
    </div>
  )
}

const tabCls = 'flex h-full flex-col items-center justify-center gap-0.5 text-xs text-muted transition active:scale-90 current:font-medium current:text-fg *:first:transition-transform *:first:duration-300 current:*:first:-translate-y-0.5'
