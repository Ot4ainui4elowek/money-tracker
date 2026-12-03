import type { CSSProperties } from 'react'
import type { Category, Store } from '../store'
import { useState } from 'react'
import { categoryColor, colorFor } from '../format'
import { guessIcon, ICON_GROUPS } from '../icons'
import { uid } from '../store'
import { CategoryIcon } from './CategoryIcon'
import { Sheet } from './Sheet'

/** Создание и правка категории: название + иконка из набора. */
export function CategorySheet({ store, cat, onClose, onSaved }: { store: Store, cat: Category, onClose: () => void, onSaved?: (id: string) => void }) {
  const { data } = store
  const isNew = !data.categories.some(c => c.id === cat.id)
  const [name, setName] = useState(cat.name)
  const [icon, setIcon] = useState(cat.icon)
  // Для новой категории иконку подбираем по названию, пока пользователь не выбрал сам
  const [iconTouched, setIconTouched] = useState(!isNew)
  const [moveTo, setMoveTo] = useState('')
  const [error, setError] = useState('')
  const used = data.txs.filter(t => t.category === cat.id && t.kind === cat.kind).length
  const others = data.categories.filter(c => c.kind === cat.kind && c.id !== cat.id)
  const color = isNew ? colorFor(cat.id, others.length) : categoryColor(data, cat.id)

  return (
    <Sheet title={isNew ? 'Новая категория' : 'Категория'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (!n)
            return setError('Введите название')
          if (others.some(c => c.name.toLowerCase() === n.toLowerCase()))
            return setError('Такая категория уже есть')
          store.saveCategory({ ...cat, name: n, icon })
          onSaved?.(cat.id)
          onClose()
        }}
      >
        <label className="field">
          <span className="label">Название</span>
          <input
            className="input"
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
          {!isNew && <span className="muted small">Новое имя и иконка появятся во всех операциях этой категории ({used}).</span>}
        </label>

        <fieldset className="field">
          <legend>Иконка</legend>
          <div className="icon-picker" style={{ '--c': color } as CSSProperties}>
            {ICON_GROUPS.map(g => (
              <div key={g.title} className="icon-group">
                <span className="icon-group-title">{g.title}</span>
                <div className="icon-grid">
                  {g.icons.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      className="icon-opt"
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

        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions sticky-actions">
          <button type="submit" className="btn btn-primary">{isNew ? 'Создать' : 'Сохранить'}</button>
        </div>

        {!isNew && (
          <div className="danger-zone">
            {used > 0 && others.length > 0 && (
              <label className="field">
                <span className="label">
                  Перед удалением перенести
                  {' '}
                  {used}
                  {' '}
                  операций в
                </span>
                <select className="input" value={moveTo} onChange={e => setMoveTo(e.target.value)}>
                  <option value="">— выберите категорию —</option>
                  {others.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <button
              type="button"
              className="btn btn-danger wide"
              disabled={others.length === 0 || (used > 0 && !moveTo)}
              onClick={() => {
                if (!confirm(used ? `Удалить «${cat.name}» и перенести операции?` : `Удалить «${cat.name}»?`))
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
            </button>
          </div>
        )}
      </form>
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
    <section className="card pad">
      <h2 className="section-title row-between">
        {title}
        <button type="button" className="link-btn" onClick={() => setEditing({ id: uid(), name: '', kind, icon: 'tag' })}>+ Категория</button>
      </h2>
      <p className="muted small">Нажмите на категорию, чтобы поменять название или иконку — изменится во всех операциях.</p>
      <div className="chips cat-chips">
        {list.map(c => (
          <button key={c.id} type="button" className="chip" onClick={() => setEditing(c)}>
            <CategoryIcon data={data} id={c.id} size="sm" />
            {c.name}
            {counts.get(c.id) ? <span className="chip-sub">{counts.get(c.id)}</span> : null}
          </button>
        ))}
      </div>
      {editing && <CategorySheet store={store} cat={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}
