import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Bucket } from '../budget'
import type { Category, Data, Store } from '../store'
import { useEffect, useRef, useState } from 'react'
import { BUCKET_LABEL, bucketOf } from '../budget'
import { categoryPath, childrenOf, uid } from '../store'
import { Button, Card, cardPad, Chip, chipCls, Chips, cn, LinkButton, Muted, SectionTitle } from '../ui'
import { CategoryIcon } from './CategoryIcon'
import { IconCheck, IconFolder, IconFolderOpen } from './Icons'

const HINT: Record<Bucket, string> = {
  need: 'Без чего не обойтись: еда, проезд, связь.',
  want: 'Необязательное: то, от чего можно отказаться.',
}
const HOLD = 220 // мс: дольше — перетаскивание, короче — нажатие или прокрутка

interface Drag { cat: Category, x: number, y: number, over: Bucket | null }

/**
 * Перетаскивание категории в другую группу. Мышью — сразу; пальцем — сразу при движении вбок или после удержания,
 * а движение вверх-вниз остаётся прокруткой страницы.
 * Группа под пальцем узнаётся по data-bucket: папка внизу или карточка группы.
 */
function useDrag(onDrop: (cat: Category, to: Bucket) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const state = useRef<{ cat: Category, id: number, x: number, y: number, active: boolean, timer: number } | null>(null)
  const drop = useRef(onDrop)
  drop.current = onDrop
  // после перетаскивания браузер присылает ещё и нажатие — его пропускаем
  const moved = useRef(false)

  useEffect(() => {
    const over = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bucket]')?.dataset.bucket as Bucket | undefined) ?? null
    const show = () => {
      const s = state.current
      if (s?.active)
        setDrag({ cat: s.cat, x: s.x, y: s.y, over: over(s.x, s.y) })
    }
    const begin = () => {
      const s = state.current
      if (!s || s.active)
        return
      s.active = true
      moved.current = true
      navigator.vibrate?.(10)
      show()
    }
    const end = (commit: boolean) => {
      const s = state.current
      if (!s)
        return
      clearTimeout(s.timer)
      state.current = null
      if (!s.active)
        return
      const to = over(s.x, s.y)
      setDrag(null)
      if (commit && to)
        drop.current(s.cat, to)
      setTimeout(() => (moved.current = false), 50)
    }
    const move = (e: PointerEvent) => {
      const s = state.current
      if (!s || e.pointerId !== s.id)
        return
      if (!s.active) {
        const dx = Math.abs(e.clientX - s.x)
        const dy = Math.abs(e.clientY - s.y)
        if (Math.hypot(dx, dy) <= (e.pointerType === 'mouse' ? 5 : 8))
          return
        if (e.pointerType !== 'mouse' && dy >= dx)
          return end(false)
        begin()
      }
      s.x = e.clientX
      s.y = e.clientY
      show()
    }
    const up = (e: PointerEvent) => e.pointerId === state.current?.id && end(true)
    const cancel = (e: PointerEvent) => e.pointerId === state.current?.id && end(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && end(false)
    const hold = () => begin()
    // слушатель стоит заранее: Safari не учитывает preventDefault у добавленного уже во время касания
    const touch = (e: TouchEvent) => state.current?.active && e.preventDefault()
    const menu = (e: Event) => state.current && e.preventDefault()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    window.addEventListener('category-hold', hold)
    window.addEventListener('touchmove', touch, { passive: false })
    window.addEventListener('contextmenu', menu)
    return () => {
      end(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('category-hold', hold)
      window.removeEventListener('touchmove', touch)
      window.removeEventListener('contextmenu', menu)
    }
  }, [])

  const start = (e: ReactPointerEvent, cat: Category) => {
    if (e.button !== 0 || state.current)
      return
    const timer = e.pointerType === 'mouse' ? 0 : window.setTimeout(() => window.dispatchEvent(new Event('category-hold')), HOLD)
    state.current = { cat, id: e.pointerId, x: e.clientX, y: e.clientY, active: false, timer }
  }
  return { drag, start, wasDrag: () => moved.current }
}

/** Переносит категории в группу. Подкатегория в группе своей категории снова наследует её, а не хранит копию. */
function moveAll(d: Data, ids: string[], to: Bucket): Data {
  // сначала общие категории: их подкатегории могут переехать вместе с ними
  const order = [...ids].sort((a, b) => Number(!!d.categories.find(c => c.id === a)?.parentId) - Number(!!d.categories.find(c => c.id === b)?.parentId))
  return order.reduce((acc, id) => {
    const c = acc.categories.find(x => x.id === id)
    if (!c || bucketOf(acc, c) === to)
      return acc
    const parent = acc.categories.find(p => p.id === c.parentId)
    const next = { ...c, bucket: parent && bucketOf(acc, parent) === to ? undefined : to }
    return { ...acc, categories: acc.categories.map(x => (x.id === id ? next : x)) }
  }, d)
}

/** Две папки внизу экрана: нажатие переносит выбранное, на них же можно отпустить перетаскиваемую категорию. */
function Folders({ data, cats, over, dragging, onPick }: { data: Data, cats: Category[], over: Bucket | null, dragging: boolean, onPick: (to: Bucket) => void }) {
  return (
    <div role="group" aria-label="Куда перенести" className="pb-safe-gap fixed inset-x-0 bottom-0 z-40 animate-sheet border-t border-line bg-bg px-4 pt-3 lg:left-60">
      <div className="mx-auto grid max-w-xl grid-cols-2 gap-2">
        {(['need', 'want'] as const).map((b) => {
          const here = cats.every(c => bucketOf(data, c) === b)
          const hot = over === b && !here
          return (
            <button
              key={b}
              type="button"
              data-bucket={b}
              disabled={here}
              onClick={() => onPick(b)}
              className={cn('flex h-24 min-w-0 flex-col items-start justify-between rounded-lg border p-3 text-left transition active:scale-97', here ? 'border-line bg-surface text-muted' : hot ? 'scale-103 border-fg bg-fg text-bg' : 'border-muted bg-surface-2 text-fg')}
            >
              {hot ? <IconFolderOpen /> : <IconFolder />}
              <span className="flex w-full min-w-0 flex-col">
                <span className="truncate font-semibold">{BUCKET_LABEL[b]}</span>
                <span className="text-xs">{here ? 'сейчас здесь' : dragging ? (hot ? 'отпустите' : 'перетащите сюда') : cats.length > 1 ? `перенести ${cats.length}` : 'перенести'}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Категории расходов по группам плана: обязательное и желания. */
export function CategoryGroups({ store, counts, onEdit }: { store: Store, counts: Map<string, number>, onEdit: (c: Category) => void }) {
  const { data } = store
  const all = data.categories.filter(c => c.kind === 'expense')
  // переносить можно только в режиме правки, чтобы не сдвинуть категорию случайно
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  // прежние группы перенесённых категорий — для отмены
  const [last, setLast] = useState<{ text: string, before: Category[] } | null>(null)
  const move = (ids: string[], to: Bucket) => {
    const next = moveAll(data, ids, to)
    const before = data.categories.filter(c => next.categories.find(x => x.id === c.id) !== c)
    setPicked([])
    if (!before.length)
      return
    store.update(d => moveAll(d, ids, to))
    setLast({ before, text: `${before.length > 1 ? `Категорий: ${before.length}` : before[0].name} → ${BUCKET_LABEL[to]}` })
  }
  // если тянут одну из выбранных, едут все выбранные
  const group = (id: string) => (picked.includes(id) ? picked : [id])
  const { drag, start, wasDrag } = useDrag((c, to) => move(group(c.id), to))
  const active = drag ? group(drag.cat.id) : picked
  const parents = all.filter(c => !c.parentId && childrenOf(data, c.id).length > 0)

  const chip = (c: Category, name: string) => {
    const on = picked.includes(c.id)
    return (
      <Chip
        key={c.id}
        soft
        aria-pressed={editing ? on : undefined}
        className={cn(editing && 'touch-pan-y select-none touch-callout-none', drag && active.includes(c.id) && 'opacity-40')}
        onPointerDown={editing ? e => start(e, c) : undefined}
        onClick={() => {
          if (!editing)
            return onEdit(c)
          if (wasDrag())
            return
          setLast(null)
          setPicked(on ? picked.filter(id => id !== c.id) : [...picked, c.id])
        }}
      >
        <CategoryIcon data={data} id={c.id} size="sm" />
        {name}
        {on ? <IconCheck size={16} /> : counts.get(c.id) ? <span className="text-xs text-muted tabular-nums">{counts.get(c.id)}</span> : null}
      </Chip>
    )
  }

  const head = (
    <div className="flex items-start justify-between gap-4">
      <Muted>
        {editing
          ? 'Нажмите на одну или несколько категорий, затем на папку внизу.'
          : 'Нажмите на категорию, чтобы поменять название, иконку или подкатегории.'}
      </Muted>
      <Button variant={editing ? 'primary' : 'secondary'} className="shrink-0" aria-pressed={editing} onClick={() => {
          setEditing(!editing)
          setPicked([])
          setLast(null)
        }}>{editing ? 'Готово' : 'Изменить группы'}</Button>
    </div>
  )

  return (
    <>
      {head}
      {(['need', 'want'] as const).map((b) => {
        const list = all.filter(c => bucketOf(data, c) === b && (!c.parentId || c.bucket))
        return (
          <Card key={b} data-group={b} data-bucket={editing ? b : undefined} className={cardPad}>
            <SectionTitle action={<LinkButton onClick={() => onEdit({ id: uid(), name: '', kind: 'expense', icon: 'tag', bucket: b })}>Добавить</LinkButton>}>
              <span className="flex items-baseline gap-2">
                {BUCKET_LABEL[b]}
                <span className="text-sm font-normal text-muted tabular-nums">{list.length}</span>
              </span>
            </SectionTitle>
            <Muted className="mb-3">{HINT[b]}</Muted>
            <Chips>
              {list.map(c => chip(c, categoryPath(data, c.id)))}
              {!list.length && <Muted>Пока пусто</Muted>}
            </Chips>
          </Card>
        )
      })}
      {parents.length > 0 && (
        <Card className={cn(cardPad, 'flex flex-col gap-4')}>
          <div>
            <SectionTitle>Подкатегории</SectionTitle>
            <Muted>Относятся туда же, куда и общая категория, если не перенести отдельно.</Muted>
          </div>
          {parents.map(c => (
            <div key={c.id} className="flex flex-col gap-2">
              <span className="text-sm text-muted">{c.name}</span>
              <Chips>{childrenOf(data, c.id).map(s => chip(s, s.name))}</Chips>
            </div>
          ))}
        </Card>
      )}
      {editing && (
        <>
          <Muted>Перенос меняет план за все месяцы. Проценты у каждого месяца остаются свои.</Muted>
          {/* место под папками, чтобы они не закрывали последние категории */}
          <div className="h-12" aria-hidden="true" />
        </>
      )}
      {last && !active.length && (
        <div role="status" className="sticky bottom-20 z-20 flex animate-enter items-center justify-between gap-3 rounded-md border border-line bg-surface-2 py-1.5 pr-2 pl-4 text-sm lg:bottom-4">
          <span className="min-w-0 truncate">{last.text}</span>
          <LinkButton
            className="shrink-0"
            onClick={() => {
              const old = new Map(last.before.map(c => [c.id, c.bucket]))
              store.update(d => ({ ...d, categories: d.categories.map(c => (old.has(c.id) ? { ...c, bucket: old.get(c.id) } : c)) }))
              setLast(null)
            }}
          >
            Отменить
          </LinkButton>
        </div>
      )}
      {active.length > 0 && <Folders data={data} cats={all.filter(c => active.includes(c.id))} over={drag?.over ?? null} dragging={!!drag} onPick={to => move(picked, to)} />}
      {drag && (
        <div aria-hidden="true" className="pointer-events-none fixed top-0 left-0 z-50" style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}>
          <span className={cn(chipCls, 'absolute w-max -translate-x-1/2 -translate-y-full scale-105 border-fg')}>
            <CategoryIcon data={data} id={drag.cat.id} size="sm" />
            {categoryPath(data, drag.cat.id)}
            {active.length > 1 && <span className="text-xs text-muted">{`и ещё ${active.length - 1}`}</span>}
          </span>
        </div>
      )}
    </>
  )
}
