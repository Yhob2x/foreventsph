import { CloseIcon, DownloadIcon } from 'dafyn'
import { later } from '@/components/later'
import { Button } from '@/components/ui/button'
import { hideInstall, startInstall, useInstallApp } from '@/lib/install-app'

const InstallSteps = later(() => import('@/components/layout/install-steps').then((module) => module.InstallSteps), () => null)

/** In the header menus, while this browser can install the site. */
export function InstallItem({ className }: { className: string }) {
  const { way } = useInstallApp()
  if (!way) return null
  return <button type="button" onClick={() => void startInstall()} className={`${className} lg:hidden`}><DownloadIcon aria-hidden="true" className="size-4" />Install the app</button>
}

/** One per layout: a quiet offer on phones from the second page on, and the steps for iPhone. */
export function InstallOffer() {
  const { offer, steps } = useInstallApp()
  return (
    <>
      {offer && (
        <section aria-label="Install the app" className="flex items-center gap-3 border-b border-border bg-brand-subtle/50 py-2 pr-1 pl-4 sm:hidden">
          <img src="/icons/icon-192.png" alt="" width="40" height="40" className="size-10 shrink-0 rounded-lg" />
          <p className="min-w-0 flex-1 text-sm leading-tight"><span className="block font-semibold">Get the app</span><span className="text-muted-foreground">On your home screen</span></p>
          <Button type="button" className="h-11 shrink-0 px-4" onClick={() => void startInstall()}>Install</Button>
          <button type="button" aria-label="Not now" onClick={hideInstall} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"><CloseIcon aria-hidden="true" className="size-5" /></button>
        </section>
      )}
      {steps && <InstallSteps />}
    </>
  )
}
