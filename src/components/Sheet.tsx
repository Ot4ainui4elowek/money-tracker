import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { IconButton } from '../ui'
import { IconClose } from './Icons'

// Открытие и закрытие. Закрытие играет «призрак» — копия окна, оставленная на время анимации,
// поэтому любое закрытие (крестик, фон, Esc, сохранение, удаление) выглядит одинаково плавно
const OPEN = 'animate-sheet backdrop:animate-fade md:animate-pop'
const CLOSE = 'animate-sheet-out backdrop:animate-fade-out md:animate-pop-out'

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Уходящая копия окна: без обработчиков и фокуса, удаляется после анимации. */
function playExit(d: HTMLDialogElement) {
  if (reduceMotion() || !d.isConnected)
    return
  const ghost = d.cloneNode(true) as HTMLDialogElement
  const scroll = d.firstElementChild?.scrollTop ?? 0
  ghost.removeAttribute('open')
  ghost.removeAttribute('id')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  ghost.className = ghost.className.replace(OPEN, CLOSE)
  document.body.append(ghost)
  try {
    ghost.showModal()
  }
  catch {
    ghost.remove()
    return
  }
  if (ghost.firstElementChild)
    ghost.firstElementChild.scrollTop = scroll
  const remove = () => {
    if (!ghost.isConnected)
      return
    ghost.close()
    ghost.remove()
  }
  ghost.addEventListener('animationend', e => e.target === ghost && remove())
  setTimeout(remove, 400)
}

/**
 * Нижняя панель на телефоне / окно по центру на широком экране. Нативный <dialog>: фокус, Esc, доступность.
 * head — своя шапка вместо заголовка, foot — низ панели; с ними шапка и низ стоят на месте, листается только середина.
 */
export function Sheet({ title, onClose, children, head, foot }: { title: string, onClose: () => void, children: ReactNode, head?: ReactNode, foot?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open)
      d.showModal()
    const root = document.documentElement
    root.classList.add('no-scroll')
    return () => {
      // вложенная панель не должна снимать блокировку прокрутки у внешней
      if (!document.querySelector('dialog[open]:not([aria-hidden])'))
        root.classList.remove('no-scroll')
    }
  }, [])

  // Очистка layout-эффекта идёт до удаления узла из документа — успеваем снять копию
  useLayoutEffect(() => {
    const d = ref.current
    return () => {
      if (d)
        playExit(d)
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`m-0 mt-auto max-h-sheet w-full max-w-none rounded-t-lg border-t border-line bg-surface p-0 text-fg backdrop:bg-overlay md:m-auto md:max-w-xl md:rounded-lg md:border ${OPEN}`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current)
          onClose()
      }}
    >
      {head || foot
        ? (
            <div className="flex max-h-sheet flex-col">
              <div className="shrink-0 px-4 pt-2 pb-3 md:px-6 md:pt-5">
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line md:hidden" aria-hidden="true" />
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">{head ?? <h2 className="text-lg font-semibold">{title}</h2>}</div>
                  <IconButton onClick={onClose} aria-label="Закрыть"><IconClose /></IconButton>
                </div>
              </div>
              <div className="min-h-0 flex-1 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-4 md:px-6">{children}</div>
              {foot && <div className="shrink-0 border-t border-line px-4 pt-3 pb-safe-gap md:px-6">{foot}</div>}
            </div>
          )
        : (
      <div className="max-h-sheet touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-2 pb-safe md:px-6 md:pt-5">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line md:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton onClick={onClose} aria-label="Закрыть"><IconClose /></IconButton>
        </div>
        <div className="pb-5">{children}</div>
      </div>
          )}
    </dialog>
  )
}
