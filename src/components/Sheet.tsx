import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { IconClose } from './Icons'

/** Нижняя панель на телефоне / окно по центру на компьютере. Нативный <dialog>: фокус, Esc, доступность. */
export function Sheet({ title, onClose, children }: { title: string, onClose: () => void, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open)
      d.showModal()
    document.documentElement.classList.add('no-scroll')
    return () => document.documentElement.classList.remove('no-scroll')
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // клик по фону закрывает
        if (e.target === ref.current)
          onClose()
      }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
