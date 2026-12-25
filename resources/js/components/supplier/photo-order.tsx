import { DragIcon, PlayIcon } from 'dafyn'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { itemName, type PortfolioItem } from '@/lib/supplier/portfolio-api'
import { cn } from '@/lib/utils'

/** Distance from the top or bottom of the screen where a drag scrolls the page. */
const EDGE = 90

/** Small pictures of all photos to drag into a new order. The arrow keys move the focused one, so no drag is needed. */
export function PhotoOrder({ items, busy, onMove }: { items: PortfolioItem[]; busy: boolean; onMove: (item: PortfolioItem, to: number) => void }) {
  const [drag, setDrag] = useState<{ id: string; to: number } | null>(null)
  // Follows the pointer between renders; null once the photo is dropped.
  const live = useRef<{ id: string; to: number; x: number; y: number; timer: number } | null>(null)
  // The dropped place shows until the new order arrives in `items`.
  const [shown, setShown] = useState(items)
  if (shown !== items) {
    setShown(items)
    setDrag(null)
  }
  useEffect(() => () => clearInterval(live.current?.timer), [])

  const order = items.map((item) => item.id)
  if (drag) {
    order.splice(order.indexOf(drag.id), 1)
    order.splice(drag.to, 0, drag.id)
  }

  function follow() {
    const now = live.current
    if (!now) return
    if (now.y < EDGE) window.scrollBy(0, -10)
    else if (now.y > window.innerHeight - EDGE) window.scrollBy(0, 10)
    const tile = document.elementFromPoint(now.x, now.y)?.closest<HTMLElement>('[data-place]')
    if (!tile) return
    const to = Number(tile.dataset.place)
    if (to === now.to) return
    now.to = to
    setDrag({ id: now.id, to })
  }

  function start(event: PointerEvent<HTMLButtonElement>, item: PortfolioItem, index: number) {
    // A finger scrolls the page as usual; only the handle picks the photo up.
    const pickedUp = event.pointerType === 'mouse' ? event.button === 0 : (event.target as Element).closest('[data-handle]')
    if (busy || live.current || !pickedUp) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    live.current = { id: item.id, to: index, x: event.clientX, y: event.clientY, timer: window.setInterval(follow, 16) }
    setDrag({ id: item.id, to: index })
  }

  function stop(keep: boolean, item: PortfolioItem, index: number) {
    const now = live.current
    if (!now) return
    clearInterval(now.timer)
    live.current = null
    if (keep && now.to !== index) onMove(item, now.to)
    else setDrag(null)
  }

  function press(event: KeyboardEvent, item: PortfolioItem, index: number) {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (event.key === 'Escape') stop(false, item, index)
    if (!step) return
    event.preventDefault()
    onMove(item, index + step)
  }

  return (
    <ol aria-label="Photo order" className="grid grid-cols-3 gap-2 select-none sm:grid-cols-4 xl:grid-cols-6">
      {items.map((item, index) => {
        const place = order.indexOf(item.id)
        const url = item.image.thumb?.url ?? item.image.card?.url
        return (
          // Moved with CSS during a drag: moving the element itself would end the drag.
          <li key={item.id} data-place={place} style={{ order: place }}>
            <button
              type="button"
              aria-label={`${itemName(item, index)}, place ${index + 1} of ${items.length}. Use the arrow keys to move it.`}
              onPointerDown={(event) => start(event, item, index)}
              onPointerMove={(event) => {
                if (!live.current) return
                live.current.x = event.clientX
                live.current.y = event.clientY
                follow()
              }}
              onPointerUp={() => stop(true, item, index)}
              onPointerCancel={() => stop(false, item, index)}
              onKeyDown={(event) => press(event, item, index)}
              onContextMenu={(event) => { if (live.current) event.preventDefault() }}
              className={cn('relative block aspect-square w-full cursor-grab overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                drag?.id === item.id && 'cursor-grabbing opacity-80 ring-3 ring-brand')}
            >
              {item.type === 'image' && url
                ? <img src={url} alt="" draggable={false} loading="lazy" decoding="async" className="size-full object-cover" />
                : <span className="flex size-full items-center justify-center bg-foreground text-white"><PlayIcon aria-hidden="true" className="size-6" /></span>}
              <span aria-hidden="true" className="absolute top-1 left-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-black/70 px-1.5 text-xs font-semibold text-white tabular-nums">{place + 1}</span>
              <span aria-hidden="true" data-handle className="absolute right-0 bottom-0 flex size-11 touch-none items-center justify-center rounded-tl-lg bg-black/70 text-white"><DragIcon className="size-5" /></span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
