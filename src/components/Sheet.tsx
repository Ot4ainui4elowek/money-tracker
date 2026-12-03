import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { IconButton } from '../ui'
import { IconClose } from './Icons'

/** Нижняя панель на телефоне / окно по центру на широком экране. Нативный <dialog>: фокус, Esc, доступность. */
export function Sheet({ title, onClose, children }: { title: string, onClose: () => void, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open)
      d.showModal()
    const root = document.documentElement
    root.classList.add('no-scroll')
    return () => {
      // вложенная панель не должна снимать блокировку прокрутки у внешней
      if (!document.querySelector('dialog[open]'))
        root.classList.remove('no-scroll')
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="m-0 mt-auto max-h-sheet w-full max-w-none animate-sheet rounded-t-lg border-t border-line bg-surface p-0 text-fg backdrop:animate-fade backdrop:bg-overlay md:m-auto md:max-w-xl md:animate-pop md:rounded-lg md:border"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current)
          onClose()
      }}
    >
      <div className="max-h-sheet touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-2 pb-safe md:px-6 md:pt-5">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line md:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton onClick={onClose} aria-label="Закрыть"><IconClose /></IconButton>
        </div>
        <div className="pb-5">{children}</div>
      </div>
    </dialog>
  )
}
