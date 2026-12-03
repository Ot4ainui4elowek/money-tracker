import type { TxPreset } from './components/TxSheet'
import type { Tx } from './store'
import type { PageProps } from './pages'
import type { Route } from './hooks'
import type { ComponentType } from 'react'
import { useState } from 'react'
import { IconHome, IconJar, IconList, IconPlus, IconSettings } from './components/Icons'
import { TxSheet } from './components/TxSheet'
import { useOnline, useRoute } from './hooks'
import { AccountsPage, HistoryPage, HomePage, SettingsPage } from './pages'
import { monthKey, todayISO, useStore } from './store'

const NAV: { id: Route, label: string, icon: ComponentType }[] = [
  { id: 'home', label: 'Обзор', icon: IconHome },
  { id: 'history', label: 'История', icon: IconList },
  { id: 'accounts', label: 'Счета', icon: IconJar },
  { id: 'settings', label: 'Настройки', icon: IconSettings },
]

const TITLES: Record<Route, string> = { home: 'Копилка', history: 'История', accounts: 'Счета', settings: 'Настройки' }

type SheetState = { tx: Tx } | TxPreset | null

export function App() {
  const store = useStore()
  const [route, go] = useRoute()
  const [month, setMonth] = useState(() => monthKey(todayISO()))
  const [sheet, setSheet] = useState<SheetState>(null)
  const online = useOnline()
  const [viewState, setView] = useState<string | null>(null)
  const view = viewState && store.data.currencies.some(c => c.code === viewState) ? viewState : store.data.mainCurrency

  const props: PageProps = {
    store,
    month,
    setMonth,
    view,
    setView,
    openTx: tx => setSheet({ tx }),
    newTx: opts => setSheet(opts),
  }

  const Page = { home: HomePage, history: HistoryPage, accounts: AccountsPage, settings: SettingsPage }[route]
  const navItems = NAV.map(n => (
    <a
      key={n.id}
      href={n.id === 'home' ? '#/' : `#/${n.id}`}
      className="nav-item"
      aria-current={route === n.id ? 'page' : undefined}
      onClick={(e) => {
        e.preventDefault()
        go(n.id)
      }}
    >
      <n.icon />
      <span>{n.label}</span>
    </a>
  ))

  return (
    <div className="app">
      <header className="topbar">
        <h1>{TITLES[route]}</h1>
        {!online && <span className="badge" role="status">Без сети — всё работает</span>}
      </header>

      <main className="content" key={route}>
        <Page {...props} />
      </main>

      <nav className="tabbar" aria-label="Разделы">
        {navItems.slice(0, 2)}
        <button type="button" className="fab" aria-label="Добавить операцию" onClick={() => setSheet({ kind: 'expense' })}>
          <IconPlus />
        </button>
        {navItems.slice(2)}
      </nav>

      {sheet && (
        <TxSheet
          key={'tx' in sheet ? sheet.tx.id : 'new'}
          store={store}
          {...sheet}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  )
}
