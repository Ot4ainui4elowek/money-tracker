import type { CSSProperties } from 'react'
import type { Category, Store } from '../store'
import { useState } from 'react'
import { colorFor, colorVar } from '../format'
import { guessIcon, ICON_GROUPS } from '../icons'
import { uid } from '../store'
import { Actions, Button, Card, cardPad, Chip, Chips, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle } from '../ui'
import { CategoryIcon } from './CategoryIcon'
import { ColorPicker } from './ColorPicker'
import { useConfirm } from './Confirm'
import { Sheet } from './Sheet'

/** Создание и правка категории: название + иконка из набора. */
export function CategorySheet({ store, cat, onClose, onSaved }: { store: Store, cat: Category, onClose: () => void, onSaved?: (id: string) => void }) {
  const { data } = store
  const isNew = !data.categories.some(c => c.id === cat.id)
  const [name, setName] = useState(cat.name)
  const [icon, setIcon] = useState(cat.icon)
  const [ask, confirmEl] = useConfirm()
  // Для новой категории иконку подбираем по названию, пока пользователь не выбрал сам
  const [iconTouched, setIconTouched] = useState(!isNew)
  const [moveTo, setMoveTo] = useState('')
  const [error, setError] = useState('')
  const used = data.txs.filter(t => t.category === cat.id && t.kind === cat.kind).length
  const others = data.categories.filter(c => c.kind === cat.kind && c.id !== cat.id)
  const [colorKey, setColorKey] = useState(cat.color ?? '')
  // «Авто» — цвет по месту в списке; выбранный вручную хранится в категории
  const index = data.categories.filter(c => c.kind === cat.kind).findIndex(c => c.id === cat.id)
  const color = colorKey ? colorVar(colorKey) : colorFor(cat.id, isNew ? others.length : index)

  return (
    <Sheet title={isNew ? 'Новая категория' : 'Категория'} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (!n)
            return setError('Введите название')
          if (others.some(c => c.name.toLowerCase() === n.toLowerCase()))
            return setError('Такая категория уже есть')
          store.saveCategory({ ...cat, name: n, icon, color: colorKey || undefined })
          onSaved?.(cat.id)
          onClose()
        }}
      >
        <Field label="Название" hint={isNew ? undefined : `Новое имя, цвет и иконка появятся во всех операциях этой категории (${used}).`}>
          <input
            className={inputCls}
            autoFocus={isNew}
            maxLength={40}
            value={name}
            placeholder={cat.kind === 'income' ? 'Например, «Зарплата»' : 'Например, «Еда»'}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
              if (!iconTouched && e.target.value.trim()) {
                const g = guessIcon(e.target.value)
                if (g !== 'tag')
                  setIcon(g)
              }
            }}
          />
        </Field>

        <ColorPicker value={colorKey} onChange={setColorKey} label="Цвет категории" />

        <fieldset className="flex min-w-0 flex-col">
          <legend className="mb-2 text-sm text-muted">Иконка</legend>
          <div className="flex max-h-80 touch-pan-y flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain p-1" style={{ '--c': color } as CSSProperties}>
            {ICON_GROUPS.map(g => (
              <div key={g.title} className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted">{g.title}</span>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                  {g.icons.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      className="grid aspect-square min-h-11 place-items-center rounded-md border border-transparent bg-surface-2 text-muted transition active:scale-95 aria-pressed:border-(--c)/40 aria-pressed:bg-(--c)/12 aria-pressed:text-(--c)"
                      aria-pressed={icon === key}
                      aria-label={label}
                      title={label}
                      onClick={() => {
                        setIcon(key)
                        setIconTouched(true)
                      }}
                    >
                      <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        {error && <ErrorText>{error}</ErrorText>}
        <Actions>
          <Button type="submit" variant="primary">{isNew ? 'Создать' : 'Сохранить'}</Button>
        </Actions>

        {!isNew && (
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            {used > 0 && others.length > 0 && (
              <Field label={`Перед удалением перенести ${used} операций в`}>
                <select className={inputCls} value={moveTo} onChange={e => setMoveTo(e.target.value)}>
                  <option value="">— выберите категорию —</option>
                  {others.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            <Button
              variant="danger"
              disabled={others.length === 0 || (used > 0 && !moveTo)}
              onClick={async () => {
                const target = others.find(c => c.id === moveTo)?.name
                if (!await ask({ title: `Удалить «${cat.name}»?`, text: used ? `${used} операций перейдут в «${target}».` : undefined, action: 'Удалить' }))
                  return
                store.update(d => ({
                  ...d,
                  categories: d.categories.filter(c => c.id !== cat.id),
                  txs: used ? d.txs.map(t => (t.category === cat.id && t.kind === cat.kind ? { ...t, category: moveTo } : t)) : d.txs,
                }))
                onClose()
              }}
            >
              Удалить категорию
            </Button>
          </div>
        )}
      </form>
      {confirmEl}
    </Sheet>
  )
}

export function CategoryEditor({ store, kind, title }: { store: Store, kind: 'expense' | 'income', title: string }) {
  const { data } = store
  const [editing, setEditing] = useState<Category | null>(null)
  const list = data.categories.filter(c => c.kind === kind)
  const counts = new Map<string, number>()
  for (const t of data.txs) {
    if (t.kind === kind)
      counts.set(t.category, (counts.get(t.category) ?? 0) + 1)
  }

  return (
    <Card className={cardPad}>
      <SectionTitle action={<LinkButton onClick={() => setEditing({ id: uid(), name: '', kind, icon: 'tag' })}>Добавить</LinkButton>}>
        {title}
      </SectionTitle>
      <Muted className="mb-3">Нажмите на категорию, чтобы поменять название или иконку — изменится во всех операциях.</Muted>
      <Chips>
        {list.map(c => (
          <Chip key={c.id} onClick={() => setEditing(c)}>
            <CategoryIcon data={data} id={c.id} size="sm" />
            {c.name}
            {counts.get(c.id) ? <span className="text-xs text-muted tabular-nums">{counts.get(c.id)}</span> : null}
          </Chip>
        ))}
      </Chips>
      {editing && <CategorySheet store={store} cat={editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}
