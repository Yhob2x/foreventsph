import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { useMarket } from '@/hooks/use-market'
import { getBestOf } from '@/lib/public/best-of'
import { getFeed } from '@/lib/public/feed'
import { cn } from '@/lib/utils'

const isWide = () => !!window.matchMedia?.('(min-width: 1024px)').matches

/**
 * Sign-in beside one piece of real work with its maker's name, as on Behance (WP-9.46): the newest admin pick, or the
 * newest work while there is none. Never by payment. Small screens show and load only the form.
 */
export function AuthSplit({ className, children }: { className?: string; children: ReactNode }) {
  const market = useMarket()
  const { data: work } = useQuery({
    queryKey: ['public-feed', 'sign-in'],
    queryFn: async () => (await getBestOf(null, 1)).data[0] ?? (await getFeed('', null, { perPage: 1 })).data[0] ?? null,
    enabled: isWide(),
    staleTime: Infinity,
  })
  return (
    <div className={cn('grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2', className)}>
      <div className="relative hidden overflow-hidden bg-foreground text-white lg:block">
        {work && <FadeImage src={work.image.large_url} srcSet={work.image.srcset ?? undefined} sizes="50vw" alt="" className="absolute inset-0 size-full object-cover object-[50%_25%]" />}
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/60 to-transparent px-10 pt-32 pb-10">
          <p className="max-w-md text-3xl font-semibold tracking-tight text-balance">Event suppliers and their real work, around {market}.</p>
          {work && <p className="mt-3 text-sm">Work by <span className="font-semibold">{work.supplier.name}</span></p>}
        </div>
      </div>
      <div className="flex min-w-0 items-center">{children}</div>
    </div>
  )
}
