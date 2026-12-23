import { cn } from '@/lib/utils'

/**
 * Loading shapes in the final layout (UI_UX_GUIDELINES §7, §14; MOTION_DESIGN_GUIDELINES §3): the page does
 * not jump when data arrives. The label is for screen readers; the shapes are hidden from them.
 */
const block = 'animate-pulse rounded bg-muted motion-reduce:animate-none'

/** Same columns and 4:3 tiles as the Home Work grid (`WorkGrid`). */
export function WorkGridSkeleton({ label = 'Loading work…', count = 10 }: { label?: string; count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>
            <div className={cn(block, 'aspect-[4/3]')} />
            <div className="mt-2 flex items-center gap-2">
              <div className={cn(block, 'size-6 rounded-full')} />
              <div className={cn(block, 'h-4 w-1/2')} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Same grid as `SupplierResults`' cards. */
export function SupplierCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading suppliers…</span>
      <div aria-hidden="true" className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex flex-col items-center rounded-xl border border-border p-1.5 pb-6">
            <div className={cn(block, 'h-24 w-full rounded-lg')} />
            <div className={cn(block, '-mt-10 size-20 rounded-full ring-4 ring-white')} />
            <div className={cn(block, 'mt-4 h-5 w-1/2')} />
            <div className={cn(block, 'mt-2 h-4 w-1/3')} />
            <div className={cn(block, 'mt-3 h-8 w-2/5 rounded-md')} />
            <div className={cn(block, 'mt-6 h-11 w-[calc(100%-1.5rem)] rounded-full')} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Banner, avatar, name lines and a row of tiles, as `ProfileLayout` draws them. */
export function ProfileSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading supplier profile…</span>
      <div aria-hidden="true">
        <div className={cn(block, 'h-40 rounded-none sm:h-[clamp(160px,calc(50vh-140px),310px)]')} />
        <div className="mx-auto grid w-full max-w-[1600px] gap-8 px-4 pb-16 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-12 lg:px-8">
          <div className="-mt-14 sm:-mt-16">
            <div className={cn(block, 'size-28 rounded-full border-4 border-white sm:size-32')} />
            <div className={cn(block, 'mt-4 h-8 w-3/4')} />
            <div className={cn(block, 'mt-3 h-4 w-1/2')} />
            <div className={cn(block, 'mt-40 h-11 rounded-full')} />
          </div>
          <div className="lg:pt-8">
            <div className={cn(block, 'h-11 w-64')} />
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[0, 1].map((i) => <div key={i} className={cn(block, 'aspect-[4/3]')} />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A row of thumbnails, for More Like This in the dark photo viewer. */
export function ThumbRowSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading similar work…</span>
      <div aria-hidden="true" className="flex gap-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 w-32 animate-pulse rounded bg-white/15 motion-reduce:animate-none sm:h-28 sm:w-36" />)}
      </div>
    </div>
  )
}
