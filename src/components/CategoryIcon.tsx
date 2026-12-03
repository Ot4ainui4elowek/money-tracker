import type { CSSProperties } from 'react'
import type { Data } from '../store'
import { categoryColor } from '../format'
import { iconOf, TransferIcon } from '../icons'

/** Круглый значок категории: иконка цвета категории на светлой подложке того же цвета. */
export function CategoryIcon({ data, id, size = 38, transfer }: { data: Data, id?: string, size?: 'sm' | 38, transfer?: boolean }) {
  const cat = data.categories.find(c => c.id === id)
  const Icon = transfer ? TransferIcon : iconOf(cat?.icon)
  const color = transfer ? 'var(--saving)' : categoryColor(data, id ?? '')
  return (
    <span className={`cat-icon ${size === 'sm' ? 'cat-icon-sm' : ''}`} style={{ '--c': color } as CSSProperties} aria-hidden="true">
      <Icon size={size === 'sm' ? 15 : 19} strokeWidth={1.9} />
    </span>
  )
}
