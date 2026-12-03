import type { Category, Store } from '../store'
import { useState } from 'react'
import { categoryBadge, categoryColor } from '../format'
import { uid } from '../store'
import { Sheet } from './Sheet'

function CategorySheet({ store, cat, onClose }: { store: Store, cat: Category, onClose: () => void }) {
  const { data } = store
  const [name, setName] = useState(cat.name)
  const [moveTo, setMoveTo] = useState('')
  const [error, setError] = useState('')
  const used = data.txs.filter(t => t.category === cat.id && t.kind === cat.kind).length
  const others = data.categories.filter(c => c.kind === cat.kind && c.id !== cat.id)
  const isNew = !data.categories.some(c => c.id === cat.id)

  return (
    <Sheet title={isNew ? 'Новая категория' : 'Категория'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (!n)
            return setError('Введите название')
          if (others.some(c => c.name === n))
            return setError('Такая категория уже есть')
          store.saveCategory({ ...cat, name: n })
          onClose()
        }}
      >
        <label className="field">
          <span className="label">Название</span>
          <input className="input" autoFocus maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="Например, «Еда🍔»" />
          {!isNew && <span className="muted small">Новое имя появится во всех операциях этой категории ({used}).</span>}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary">Сохранить</button>
        </div>

        {!isNew && (
          <div className="danger-zone">
            {used > 0 && others.length > 0 && (
              <label className="field">
                <span className="label">
                  Перед удалением перенести {used} операций в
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
        <button type="button" className="link-btn" onClick={() => setEditing({ id: uid(), name: '', kind })}>+ Категория</button>
      </h2>
      <p className="muted small">Нажмите на категорию, чтобы переименовать — имя поменяется во всех операциях.</p>
      <div className="chips cat-chips">
        {list.map(c => (
          <button key={c.id} type="button" className="chip" onClick={() => setEditing(c)}>
            <span className="cat-badge" style={{ background: categoryColor(data, c.id) }} aria-hidden="true">{categoryBadge(c.name)}</span>
            {c.name}
            {counts.get(c.id) ? <span className="chip-sub">{counts.get(c.id)}</span> : null}
          </button>
        ))}
      </div>
      {editing && <CategorySheet store={store} cat={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}
