import { useEffect, useState } from 'react'

export type Route = 'home' | 'history' | 'accounts' | 'settings'
const ROUTES: Route[] = ['home', 'history', 'accounts', 'settings']

function readHash(): [Route, string] {
  const [head = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/')
  return ROUTES.includes(head as Route) ? [head as Route, sub] : ['home', '']
}

/**
 * Маршрутизация по #hash — работает на GitHub Pages без настройки сервера.
 * Вложенная страница — второй сегмент: #/settings/currencies.
 */
export function useRoute(): [Route, (r: Route) => void, string] {
  const [[route, sub], setRoute] = useState(readHash)
  useEffect(() => {
    const on = () => {
      setRoute(readHash())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = (r: Route) => {
    location.hash = r === 'home' ? '/' : `/${r}`
    window.scrollTo({ top: 0 })
  }
  return [route, go, sub]
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Установка на рабочий стол: кнопка (Chrome/Android/Edge) или подсказка (iOS Safari). */
export function useInstall() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(() =>
    matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  return {
    installed,
    canPrompt: !!event,
    isIOS,
    prompt: async () => {
      if (!event)
        return
      await event.prompt()
      await event.userChoice
      setEvent(null)
    },
  }
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
