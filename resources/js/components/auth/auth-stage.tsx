import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { FadeImage } from '@/components/public/fade-image'
import { useMarket } from '@/hooks/use-market'
import { getBestOf } from '@/lib/public/best-of'
import { getFeed } from '@/lib/public/feed'

const isWide = () => !!window.matchMedia?.('(min-width: 1024px)').matches

/**
 * A sign-in card on one piece of real work with its maker's name, as on Behance (WP-9.46, WP-9.48): the newest admin
 * pick, or the newest work while there is none. Never by payment. Small screens show and load only the card.
 */
export function AuthStage({ children }: { children: ReactNode }) {
  const market = useMarket()
  const { data: work } = useQuery({
    queryKey: ['public-feed', 'sign-in'],
    queryFn: async () => (await getBestOf(null, 1)).data[0] ?? (await getFeed('', null, { perPage: 1 })).data[0] ?? null,
    enabled: isWide(),
    staleTime: Infinity,
  })
  return (
    <div className="relative isolate flex justify-center sm:min-h-[calc(100dvh-4rem)] sm:items-center sm:bg-muted sm:py-10 lg:justify-end lg:px-[7%]">
      <div className="absolute inset-0 -z-10 hidden overflow-hidden bg-foreground text-white lg:block">
        {work && <FadeImage src={work.image.large_url} srcSet={work.image.srcset ?? undefined} sizes="100vw" alt="" className="absolute inset-0 size-full object-cover object-[50%_25%]" />}
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/55 to-transparent px-10 pt-40 pb-10">
          <p className="max-w-sm text-3xl font-bold tracking-tight text-balance xl:max-w-lg xl:text-4xl">Event suppliers and their real work, around {market}.</p>
          {work && (
            <p className="mt-5 flex items-center gap-3 text-sm">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white font-semibold text-foreground">
                {work.supplier.logo_url ? <img src={work.supplier.logo_url} alt="" className="size-full object-cover" /> : work.supplier.name.charAt(0).toUpperCase()}
              </span>
              <span>Work by <span className="font-semibold">{work.supplier.name}</span></span>
            </p>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}
