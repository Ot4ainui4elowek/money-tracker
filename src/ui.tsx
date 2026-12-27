/**
 * Общие элементы интерфейса на Tailwind. Экраны собираются из них, а не из своих классов:
 * так отступы (сетка 4 px), скругления (sm / md / lg / full) и цвета везде одни.
 */
import type { ButtonHTMLAttributes, CSSProperties, HTMLAttributes, ReactNode } from 'react'

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

// ---------- Поверхности ----------

export function Card({ className, ...p }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-lg border border-line bg-surface', className)} {...p} />
}

export const cardPad = 'p-4 md:p-5'

export function SectionTitle({ children, action }: { children: ReactNode, action?: ReactNode }) {
  return (
    <h2 className="mb-3 flex min-h-8 items-center justify-between gap-3 text-base font-semibold">
      {children}
      {action}
    </h2>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-6 text-center text-sm text-muted">{children}</p>
}

// ---------- Кнопки ----------

const btnBase = 'inline-flex h-12 items-center justify-center gap-2 rounded-md px-4 text-base font-medium transition active:scale-98 disabled:opacity-40 disabled:active:scale-100'

export const btnVariants = {
  primary: 'bg-fg text-bg',
  secondary: 'bg-surface-2 text-fg',
  danger: 'bg-expense/10 text-expense',
  income: 'bg-income text-on-color',
  expense: 'bg-expense text-on-color',
  saving: 'bg-saving text-on-color',
  transfer: 'bg-saving text-on-color',
} as const

export type ButtonVariant = keyof typeof btnVariants

export function Button({ variant = 'secondary', className, type = 'button', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button type={type} className={cn(btnBase, btnVariants[variant], className)} {...p} />
}

export function IconButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn('grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-fg transition active:scale-95', className)} {...p} />
}

export function LinkButton({ className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cn('h-8 px-1 text-sm font-medium text-fg underline decoration-line underline-offset-4 transition-colors hover:decoration-fg active:opacity-60', className)} {...p} />
}

// ---------- Выбор ----------

/** Чип: выбор одного из многих (aria-pressed / aria-checked подсвечивают выбранный). */
const chipBase = 'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm transition active:scale-95'
export const chipCls = `${chipBase} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg`
/** Спокойный выбор: серая заливка вместо контрастной, для второстепенного уровня. */
const chipSoft = `${chipBase} aria-checked:border-muted aria-checked:bg-surface-2 aria-pressed:border-muted aria-pressed:bg-surface-2`

export function Chip({ className, soft, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { soft?: boolean }) {
  return <button type="button" className={cn(soft ? chipSoft : chipCls, className)} {...p} />
}

export function Chips({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-wrap gap-2', className)} {...p} />
}

/** Сегмент из 2–4 вариантов. */
export function Segmented<T extends string>({ value, options, onChange, label, size = 'md' }: {
  value: T
  options: { value: T, label: ReactNode, tone?: 'income' | 'expense' | 'saving' }[]
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
}) {
  const tone = { income: 'aria-checked:text-income', expense: 'aria-checked:text-expense', saving: 'aria-checked:text-saving' }
  const i = Math.max(0, options.findIndex(o => o.value === value))
  return (
    <div role="radiogroup" aria-label={label} className="relative grid auto-cols-fr grid-flow-col gap-1 rounded-md bg-surface-2 p-1" style={{ '--n': options.length, '--i': i } as CSSProperties}>
      {/* выбранный вариант подсвечивает «бегунок», он переезжает к новому выбору */}
      <span aria-hidden="true" className="seg-thumb pointer-events-none absolute inset-y-1 left-1 rounded-sm bg-surface transition-transform duration-300 ease-out" />
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative rounded-sm font-medium text-muted transition-colors duration-300 active:scale-97 aria-checked:text-fg',
            size === 'sm' ? 'h-9 text-sm' : 'h-10',
            o.tone && tone[o.tone],
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- Поля ----------

export const inputCls = 'h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3.5 text-base text-fg placeholder:text-muted focus:border-fg focus:outline-none disabled:opacity-60'

export function Label({ children }: { children: ReactNode }) {
  return <span className="text-sm text-muted">{children}</span>
}

export function Field({ label, hint, children, className }: { label: ReactNode, hint?: ReactNode, children: ReactNode, className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label>{label}</Label>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  )
}

/** Поле с подписью валюты справа. */
export function Suffix({ suffix, children }: { suffix: ReactNode, children: ReactNode }) {
  return (
    <span className="relative block">
      {children}
      <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-medium text-muted">{suffix}</span>
    </span>
  )
}

export function Check({ checked, onChange, children }: { checked: boolean, onChange: (v: boolean) => void, children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" className="size-5 shrink-0 accent-fg" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p role="alert" className="animate-enter text-sm font-medium text-expense">{children}</p>
}

export function Muted({ children, className }: { children: ReactNode, className?: string }) {
  return <p className={cn('text-sm text-muted', className)}>{children}</p>
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="flex gap-2 *:last:flex-1">{children}</div>
}

/** Переключатель (вкл/выкл) с подписью слева. */
export function Switch({ checked, onChange, children, hint }: { checked: boolean, onChange: (v: boolean) => void, children: ReactNode, hint?: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col">
        <span className="text-sm">{children}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-fg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-surface after:transition-transform after:duration-300 after:ease-out peer-checked:after:translate-x-5 active:after:scale-x-110"
      />
    </label>
  )
}
