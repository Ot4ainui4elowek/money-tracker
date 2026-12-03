import type { CSSProperties } from 'react'
import { CATEGORY_COLORS, colorVar } from '../format'
import { cn } from '../ui'

/** Выбор цвета из палитры: пустое значение — «Авто» / «Нет» (подпись задаёт место использования). */
export function ColorPicker({ value, onChange, label, emptyLabel = 'Авто' }: { value: string, onChange: (key: string) => void, label: string, emptyLabel?: string }) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="mb-2 text-sm text-muted">Цвет</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          onClick={() => onChange('')}
          className="h-10 rounded-full border border-line px-3.5 text-sm transition-colors aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg"
        >
          {emptyLabel}
        </button>
        {CATEGORY_COLORS.map(c => (
          <button
            key={c.key}
            type="button"
            role="radio"
            aria-checked={value === c.key}
            aria-label={c.label}
            title={c.label}
            onClick={() => onChange(c.key)}
            style={{ '--c': colorVar(c.key) } as CSSProperties}
            className={cn('grid size-10 place-items-center rounded-full bg-(--c) ring-offset-2 ring-offset-surface transition aria-checked:ring-2 aria-checked:ring-fg')}
          />
        ))}
      </div>
    </fieldset>
  )
}
