import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Bucket } from '../budget'
import type { Category, Data, Store } from '../store'
import { useEffect, useRef, useState } from 'react'
import { BUCKET_LABEL, bucketOf } from '../budget'
import { categoryPath, childrenOf, uid } from '../store'
import { Button, Card, cardPad, Chip, chipCls, Chips, cn, LinkButton, Muted, SectionTitle } from '../ui'
import { CategoryIcon } from './CategoryIcon'

const HINT: Record<Bucket, string> = {
  need: 'Без чего не обойтись: еда, проезд, связь.',
  want: 'Необязательное: то, от чего можно отказаться.',
}
const HOLD = 220 // мс: дольше — перетаскивание, короче — нажатие или прокрутка
const EDGE = 110 // у краёв экрана страница прокручивается сама

interface Drag { cat: Category, x: number, y: number, over: Bucket | null }

/**
 * Перетаскивание категории в другую группу. Мышью — сразу; пальцем — сразу при движении вбок или после удержания,
 * а движение вверх-вниз остаётся прокруткой страницы.
 * Группа под пальцем узнаётся по data-bucket.
 */
function useDrag(onDrop: (cat: Category, to: Bucket) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const state = useRef<{ cat: Category, id: number, x: number, y: number, active: boolean, timer: number } | null>(null)
  const drop = useRef(onDrop)
  drop.current = onDrop
  // после перетаскивания браузер присылает ещё и нажатие — его пропускаем
  const moved = useRef(false)

  useEffect(() => {
    let frame = 0
    const over = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bucket]')?.dataset.bucket as Bucket | undefined) ?? null
    const show = () => {
      const s = state.current
      if (s?.active)
        setDrag({ cat: s.cat, x: s.x, y: s.y, over: over(s.x, s.y) })
    }
    const scroll = () => {
      const s = state.current
      if (!s?.active)
        return
      const d = s.y < EDGE ? s.y - EDGE : s.y > innerHeight - EDGE ? s.y - innerHeight + EDGE : 0
      if (d) {
        window.scrollBy(0, d / 8)
        show()
      }
      frame = requestAnimationFrame(scroll)
    }
    const begin = () => {
      const s = state.current
      if (!s || s.active)
        return
      s.active = true
      moved.current = true
      navigator.vibrate?.(10)
      show()
      frame = requestAnimationFrame(scroll)
    }
    const end = (commit: boolean) => {
      const s = state.current
      if (!s)
        return
      clearTimeout(s.timer)
      cancelAnimationFrame(frame)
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

/** Перенос в группу. Подкатегория в группе своей категории снова наследует её, а не хранит копию. */
function moveTo(data: Data, c: Category, to: Bucket): Category {
  const parent = data.categories.find(p => p.id === c.parentId)
  return { ...c, bucket: parent && bucketOf(data, parent) === to ? undefined : to }
}

/** Режим правки: две колонки рядом, категорию достаточно сдвинуть вбок или нажать. */
function MoveBoard({ store }: { store: Store }) {
  const { data } = store
  const [last, setLast] = useState<{ cat: Category, to: Bucket } | null>(null)
  const put = (c: Category, to: Bucket) => {
    if (bucketOf(data, c) === to)
      return
    store.saveCategory(moveTo(data, c, to))
    setLast({ cat: c, to })
  }
  const { drag, start, wasDrag } = useDrag(put)
  const roots = data.categories.filter(c => c.kind === 'expense' && !c.parentId)

  // подкатегория стоит под своей категорией, а перенесённая отдельно — в конце другой колонки, с полным именем
  const rows = (b: Bucket) => [
    ...roots.filter(c => bucketOf(data, c) === b).flatMap(c => [
      { c, name: c.name, sub: false },
      ...childrenOf(data, c.id).filter(x => bucketOf(data, x) === b).map(x => ({ c: x, name: x.name, sub: true })),
    ]),
    ...roots.filter(c => bucketOf(data, c) !== b).flatMap(c => childrenOf(data, c.id).filter(x => bucketOf(data, x) === b).map(x => ({ c: x, name: categoryPath(data, x.id), sub: false }))),
  ]

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(['need', 'want'] as const).map((b) => {
          const to: Bucket = b === 'need' ? 'want' : 'need'
          const list = rows(b)
          return (
            <section key={b} data-bucket={b} aria-label={BUCKET_LABEL[b]} className={cn('flex min-w-0 flex-col gap-1.5 rounded-lg border p-2 transition-colors', drag ? 'border-dashed border-muted' : 'border-line', drag?.over === b ? 'bg-surface-2' : 'bg-surface')}>
              <h2 className="flex items-baseline justify-between gap-2 px-1 py-1 text-sm font-semibold">
                <span className="truncate">{BUCKET_LABEL[b]}</span>
                <span className="font-normal text-muted tabular-nums">{list.length}</span>
              </h2>
              {list.map(({ c, name, sub }) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`${categoryPath(data, c.id)}: перенести в «${BUCKET_LABEL[to]}»`}
                  className={cn('flex min-h-11 min-w-0 touch-pan-y items-center gap-2 rounded-md border border-line bg-surface py-1.5 pr-2 pl-3.5 text-left text-sm transition select-none touch-callout-none active:scale-97', sub && 'ml-4', drag?.cat.id === c.id && 'opacity-40')}
                  onPointerDown={e => start(e, c)}
                  onClick={() => !wasDrag() && put(c, to)}
                >
                  <CategoryIcon data={data} id={c.id} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                </button>
              ))}
              {!list.length && <p className="px-1 py-3 text-sm text-muted">Пока пусто</p>}
            </section>
          )
        })}
      </div>
      <Muted>Перенос меняет план за все месяцы. Проценты у каждого месяца остаются свои.</Muted>

      {last && (
        <div role="status" className="sticky bottom-20 z-20 flex animate-enter items-center justify-between gap-3 rounded-md border border-line bg-surface-2 py-1.5 pr-2 pl-4 text-sm lg:bottom-4">
          <span className="min-w-0 truncate">{`${last.cat.name} → ${BUCKET_LABEL[last.to]}`}</span>
          <LinkButton
            className="shrink-0"
            onClick={() => {
              store.saveCategory(last.cat)
              setLast(null)
            }}
          >
            Отменить
          </LinkButton>
        </div>
      )}
      {drag && (
        <div aria-hidden="true" className="pointer-events-none fixed top-0 left-0 z-50" style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}>
          <span className={cn(chipCls, 'absolute w-max -translate-x-1/2 -translate-y-full scale-105 border-fg')}>
            <CategoryIcon data={data} id={drag.cat.id} size="sm" />
            {categoryPath(data, drag.cat.id)}
          </span>
        </div>
      )}
    </>
  )
}

/** Категории расходов по группам плана: обязательное и желания. */
export function CategoryGroups({ store, counts, onEdit }: { store: Store, counts: Map<string, number>, onEdit: (c: Category) => void }) {
  const { data } = store
  const all = data.categories.filter(c => c.kind === 'expense')
  // переносить можно только в режиме правки, чтобы не сдвинуть категорию случайно
  const [editing, setEditing] = useState(false)
  const parents = all.filter(c => !c.parentId && childrenOf(data, c.id).length > 0)

  const chip = (c: Category, name: string) => (
    <Chip key={c.id} onClick={() => onEdit(c)}>
      <CategoryIcon data={data} id={c.id} size="sm" />
      {name}
      {counts.get(c.id) ? <span className="text-xs text-muted tabular-nums">{counts.get(c.id)}</span> : null}
    </Chip>
  )

  const head = (
    <div className="flex items-start justify-between gap-4">
      <Muted>
        {editing
          ? 'Сдвиньте категорию вбок, в другую колонку, или просто нажмите на неё.'
          : 'Нажмите на категорию, чтобы поменять название, иконку или подкатегории.'}
      </Muted>
      <Button variant={editing ? 'primary' : 'secondary'} className="shrink-0" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Готово' : 'Изменить группы'}</Button>
    </div>
  )

  if (editing) {
    return (
      <>
        {head}
        <MoveBoard store={store} />
      </>
    )
  }

  return (
    <>
      {head}
      {(['need', 'want'] as const).map((b) => {
        const list = all.filter(c => bucketOf(data, c) === b && (!c.parentId || c.bucket))
        return (
          <Card key={b} data-group={b} className={cardPad}>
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
    </>
  )
}
