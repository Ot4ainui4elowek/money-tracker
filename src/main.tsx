import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Safari на iPhone не слушается ни viewport, ни touch-action для щипка — гасим его жесты сами
for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(name, e => e.preventDefault(), { passive: false })
// второй палец на экране (в том числе внутри окон-панелей) — тоже не увеличиваем
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 || ((e as TouchEvent & { scale?: number }).scale ?? 1) !== 1)
    e.preventDefault()
}, { passive: false })

// Service worker — только в собранной версии (в dev мешает горячей перезагрузке)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        // Приложение с ярлыка на iPhone не перезапускается само: проверяем обновление при каждом возврате в него
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible')
            reg.update().catch(() => {})
        })
      })
      .catch(e => console.error('SW', e))
  })
  // Новая версия установилась — перезагружаем, но не посреди ввода (пока открыто окно, ждём)
  const hadController = !!navigator.serviceWorker.controller
  let reloading = false
  const reload = () => {
    if (reloading || document.querySelector('dialog[open]'))
      return
    reloading = true
    location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController)
      return
    reload()
    document.addEventListener('visibilitychange', reload)
  })
}
