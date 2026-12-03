import type { CSSProperties } from 'react'
import type { Data } from '../store'
import { categoryColor } from '../format'
import { iconOf, TransferIcon } from '../icons'
import { cn } from '../ui'

/** Значок категории: иконка её цвета на светлой подложке того же цвета (цвет — из данных, поэтому через --c). */
export function CategoryIcon({ data, id, size = 'md', transfer }: { data: Data, id?: string, size?: 'sm' | 'md', transfer?: boolean }) {
  const cat = data.categories.find(c => c.id === id)
  const Icon = transfer ? TransferIcon : iconOf(cat?.icon)
  const color = transfer ? 'var(--color-saving)' : categoryColor(data, id ?? '')
  return (
    <span
      aria-hidden="true"
      style={{ '--c': color } as CSSProperties}
      className={cn(
        'grid shrink-0 place-items-center bg-(--c)/12 text-(--c)',
        size === 'sm' ? '-ml-2 size-7 rounded-sm' : 'size-10 rounded-md',
      )}
    >
      <Icon size={size === 'sm' ? 16 : 20} strokeWidth={1.75} />
    </span>
  )
}
