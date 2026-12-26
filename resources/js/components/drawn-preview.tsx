import { keepPreviousData, useQuery, type QueryKey } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { cn } from '@/lib/utils'

/** A picture the server draws from `input`. Waits for a pause in typing and keeps the last picture meanwhile. */
export function DrawnPreview<T>({ input, queryKey, draw, ratio, alt, className }: {
  input: T; queryKey: (settled: T) => QueryKey; draw: (settled: T) => Promise<Blob>; ratio: { width: number; height: number }; alt: string; className?: string
}) {
  const [settled, setSettled] = useState(input)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(input), 700)
    return () => clearTimeout(timer)
  }, [input])
  const picture = useQuery({
    queryKey: queryKey(settled),
    queryFn: () => draw(settled),
    placeholderData: keepPreviousData,
    // The same content is never drawn twice while it is on screen; soon after leaving, a changed profile shows again.
    staleTime: Infinity,
    gcTime: 10_000,
    retry: false,
  })
  // The last good picture stays when a later one fails.
  const [shown, setShown] = useState<Blob>()
  if (picture.data && picture.data !== shown) setShown(picture.data)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!shown) return
    const next = URL.createObjectURL(shown)
    // The object URL is an outside resource: made and revoked here, so its state is set here too.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [shown])

  return (
    <div className="grid gap-3">
      <div aria-busy={picture.isFetching} style={{ aspectRatio: `${ratio.width} / ${ratio.height}` }} className={cn('relative w-full overflow-hidden rounded-lg border border-border bg-muted', className)}>
        {url && <img src={url} alt={alt} className={cn('absolute inset-0 size-full object-contain transition-opacity', picture.isFetching && 'opacity-50')} />}
        <p role="status" className={picture.isFetching ? 'absolute inset-0 flex items-center justify-center text-sm font-semibold' : 'sr-only'}>
          {picture.isFetching ? 'Drawing your preview…' : picture.isSuccess ? 'Preview ready' : ''}
        </p>
      </div>
      {picture.isError && <FormAlert error={withFieldMessage(picture.error)} onRetry={() => void picture.refetch()} />}
    </div>
  )
}
