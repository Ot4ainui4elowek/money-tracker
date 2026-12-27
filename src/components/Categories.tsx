import type { CSSProperties } from 'react'
import type { Bucket } from '../budget'
import type { Category, Store } from '../store'
import { useState } from 'react'
import { BUCKET_LABEL, bucketOf } from '../budget'
import { categoryColor, colorFor, colorVar } from '../format'
import { guessIcon, ICON_GROUPS } from '../icons'
import { categoryPath, childrenOf, uid } from '../store'
import { Actions, Button, Card, cardPad, Chip, Chips, ErrorText, Field, inputCls, LinkButton, Muted, SectionTitle, Segmented } from '../ui'
import { CategoryGroups } from './CategoryGroups'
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
  const subs = childrenOf(data, cat.id)
  const [sub, setSub] = useState<Category | null>(null)
  const [parentId, setParentId] = useState(cat.parentId ?? '')
  // группа плана: '' — как у категории, в которую входит
  const [bucket, setBucket] = useState<Bucket | ''>(cat.bucket ?? (cat.parentId ? '' : isNew ? '' : bucketOf(data, cat)))
  // удаляется вместе с подкатегориями, поэтому считаем и их операции
  const gone = new Set([cat.id, ...subs.map(c => c.id)])
  const used = data.txs.filter(t => gone.has(t.category) && t.kind === cat.kind).length
  const others = data.categories.filter(c => c.kind === cat.kind && !gone.has(c.id))
  const parents = data.categories.filter(c => c.kind === cat.kind && !c.parentId && c.id !== cat.id)
  const siblings = data.categories.filter(c => c.kind === cat.kind && c.id !== cat.id && (c.parentId ?? '') === parentId)
  const [colorKey, setColorKey] = useState(cat.color ?? '')
  // «Авто» — цвет по месту в списке; выбранный вручную хранится в категории
  const index = data.categories.filter(c => c.kind === cat.kind).findIndex(c => c.id === cat.id)
  const color = colorKey ? colorVar(colorKey) : parentId ? categoryColor(data, parentId) : colorFor(cat.id, isNew ? others.length : index)
  const rename = (v: string) => {
    setName(v)
    setError('')
    if (iconTouched || !v.trim())
      return
    // «Еда» внутри «Софы» получает ту же иконку, что и обычная «Еда»
    const twin = parentId && data.categories.find(c => c.kind === cat.kind && c.name.toLowerCase() === v.trim().toLowerCase())
    const g = twin ? twin.icon : guessIcon(v)
    if (g !== 'tag')
      setIcon(g)
  }
  const currentBucket = bucket || bucketOf(data, { ...cat, icon, parentId: parentId || undefined, bucket: undefined })

  return (
    <Sheet title={isNew ? (cat.parentId ? 'Новая подкатегория' : 'Новая категория') : parentId ? 'Подкатегория' : 'Категория'} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (!n)
            return setError('Введите название')
          if (siblings.some(c => c.name.toLowerCase() === n.toLowerCase()))
            return setError('Такая категория уже есть')
          store.saveCategory({
            ...cat,
            name: n,
            icon,
            color: colorKey || undefined,
            parentId: parentId || undefined,
            bucket: cat.kind === 'income' ? undefined : parentId ? bucket || undefined : currentBucket,
          })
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
            onChange={e => rename(e.target.value)}
          />
        </Field>

        {!subs.length && parents.length > 0 && (
          <Field label="Входит в категорию">
            <select
              className={inputCls}
              value={parentId}
              onChange={(e) => {
                setParentId(e.target.value)
                setBucket(e.target.value ? '' : cat.bucket ?? '')
                setError('')
              }}
            >
              <option value="">Нет, это отдельная категория</option>
              {parents.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}

        {!isNew && !parentId && (
          <div className="flex flex-col gap-2">
            <span className="text-sm text-muted">Подкатегории</span>
            <Chips>
              {subs.map(c => (
                <Chip key={c.id} onClick={() => setSub(c)}>
                  <CategoryIcon data={data} id={c.id} size="sm" />
                  {c.name}
                </Chip>
              ))}
              <Chip className="border-dashed text-muted" onClick={() => setSub({ id: uid(), name: '', kind: cat.kind, icon: 'tag', parentId: cat.id })}>+ Добавить</Chip>
            </Chips>
          </div>
        )}

        {cat.kind === 'expense' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm text-muted">В плане месяца</span>
            <Segmented<Bucket | ''>
              label="В плане месяца"
              size="sm"
              value={parentId ? bucket : currentBucket}
              onChange={setBucket}
              options={[
                ...(parentId ? [{ value: '' as const, label: 'Как у общей' }] : []),
                { value: 'need', label: BUCKET_LABEL.need },
                { value: 'want', label: BUCKET_LABEL.want },
              ]}
            />
          </div>
        )}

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
                  {others.map(c => <option key={c.id} value={c.id}>{categoryPath(data, c.id)}</option>)}
                </select>
              </Field>
            )}
            <Button
              variant="danger"
              disabled={others.length === 0 || (used > 0 && !moveTo)}
              onClick={async () => {
                const target = categoryPath(data, moveTo)
                if (!await ask({ title: `Удалить «${cat.name}»?`, text: [subs.length ? `Вместе с подкатегориями: ${subs.map(c => c.name).join(', ')}.` : '', used ? `${used} операций перейдут в «${target}».` : ''].filter(Boolean).join(' ') || undefined, action: 'Удалить' }))
                  return
                store.update(d => ({
                  ...d,
                  categories: d.categories.filter(c => !gone.has(c.id)),
                  txs: used ? d.txs.map(t => (gone.has(t.category) && t.kind === cat.kind ? { ...t, category: moveTo } : t)) : d.txs,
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
      {sub && <CategorySheet store={store} cat={sub} onClose={() => setSub(null)} />}
    </Sheet>
  )
}

export function CategoryEditor({ store, kind, title }: { store: Store, kind: 'expense' | 'income', title: string }) {
  const { data } = store
  const [editing, setEditing] = useState<Category | null>(null)
  const list = data.categories.filter(c => c.kind === kind && !c.parentId)
  const counts = new Map<string, number>()
  for (const t of data.txs) {
    if (t.kind === kind)
      counts.set(t.category, (counts.get(t.category) ?? 0) + 1)
  }

  if (kind === 'expense') {
    return (
      <>
        <CategoryGroups store={store} counts={counts} onEdit={setEditing} />
        {editing && <CategorySheet store={store} cat={editing} onClose={() => setEditing(null)} />}
      </>
    )
  }

  const chip = (c: Category) => (
    <Chip key={c.id} onClick={() => setEditing(c)}>
      <CategoryIcon data={data} id={c.id} size="sm" />
      {c.name}
      {counts.get(c.id) ? <span className="text-xs text-muted tabular-nums">{counts.get(c.id)}</span> : null}
    </Chip>
  )

  return (
    <Card className={cardPad}>
      <SectionTitle action={<LinkButton onClick={() => setEditing({ id: uid(), name: '', kind, icon: 'tag' })}>Добавить</LinkButton>}>
        {title}
      </SectionTitle>
      <Muted className="mb-3">Нажмите на категорию, чтобы поменять название, иконку или добавить подкатегории. Изменится во всех операциях.</Muted>
      <Chips>
        {list.map(chip)}
      </Chips>
      {list.filter(c => childrenOf(data, c.id).length).map(c => (
        <div key={c.id} className="mt-4 flex flex-col gap-2">
          <span className="text-sm text-muted">{`Внутри «${c.name}»`}</span>
          <Chips>{childrenOf(data, c.id).map(chip)}</Chips>
        </div>
      ))}
      {editing && <CategorySheet store={store} cat={editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}
