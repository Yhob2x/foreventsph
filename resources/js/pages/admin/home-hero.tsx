import { Optional } from '@/components/ui/label-text'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon, ArrowRightIcon, ImagePlusIcon, TrashIcon } from 'dafyn'
import { useRef, useState, type FormEvent } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { HeroCarousel } from '@/components/public/hero-carousel'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useWallWorks } from '@/hooks/use-discovery'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { addHeroPhoto, getHomeHero, homeHeroKey, orderHeroPhotos, removeHeroPhoto, saveHeroSlides, type HomeHeroSettings } from '@/lib/admin/home-hero-api'
import { getFeed } from '@/lib/public/feed'
import { toast } from '@/lib/toast'

type Slide = HomeHeroSettings['slides'][number]
const ABOUT: Record<Slide['key'], { name: string; note: string }> = {
  welcome: { name: 'Welcome', note: 'Pennants with your photos. Buttons: Explore work, List your business.' },
  suppliers: { name: 'Suppliers', note: 'Your Best of foreventsPh picks come first, then the newest work of suppliers. Choose picks in Best of. It hides itself while nobody has published work.' },
  planner: { name: 'Event planner', note: 'An example plan. Buttons: See the planner, Ask for offers.' },
}

function Photos({ hero, onChange }: { hero: HomeHeroSettings; onChange: (hero: HomeHeroSettings) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const names = hero.photos.map((photo) => photo.name)
  const free = hero.max_photos - names.length
  const change = useMutation({
    mutationFn: async (action: { add: File[] } | { order: string[] } | { remove: string }) => {
      if ('order' in action) return orderHeroPhotos(action.order)
      if ('remove' in action) return removeHeroPhoto(action.remove)
      let latest = hero
      // One at a time, and shown at once: when one fails, the ones before it stay.
      for (const photo of action.add) onChange(latest = await addHeroPhoto(photo))
      return latest
    },
    onSuccess: (latest, action) => {
      onChange(latest)
      if ('add' in action) toast(action.add.length === 1 ? 'Photo added.' : `${action.add.length} photos added.`)
      if ('remove' in action) toast('Photo removed.')
    },
  })
  const move = (from: number, to: number) => {
    const order = [...names]
    order.splice(to, 0, ...order.splice(from, 1))
    change.mutate({ order })
  }

  return (
    <section aria-labelledby="hero-photos" className="grid gap-4 rounded-lg border border-border p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="hero-photos" className="font-semibold">Photos on the Welcome slide</h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">Up to {hero.max_photos} upright photos that foreventsPh may use. The first ones hang in the middle; phones show the first and the third. Changes are live at once.</p>
        </div>
        <Button size="lg" className="h-11" disabled={free <= 0 || change.isPending} onClick={() => input.current?.click()}><ImagePlusIcon aria-hidden="true" /> {change.isPending && 'add' in change.variables ? 'Adding…' : 'Add photos'}</Button>
        <input
          ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Photos for the Welcome slide"
          onChange={(event) => {
            const files = [...event.target.files ?? []]
            event.target.value = ''
            if (files.length > free) toast(`There is room for ${free} more. Only the first ${free} are added.`)
            if (files.length > 0) change.mutate({ add: files.slice(0, free) })
          }}
        />
      </div>
      {change.isError && <FormAlert error={toApiError(change.error)} />}
      {names.length === 0 ? <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">No photos yet. The pennants hang alone.</p> : (
        <ol className="flex flex-wrap gap-4">
          {hero.photos.map((photo, i) => (
            <li key={photo.name} className="w-32">
              <img src={photo.url} alt={`Photo ${i + 1}`} className="h-40 w-32 rounded-md border border-border bg-muted object-cover" />
              <div className="mt-1 flex justify-between">
                <Button variant="ghost" size="icon" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0 || change.isPending} onClick={() => move(i, i - 1)}><ArrowLeftIcon aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Move photo ${i + 1} later`} disabled={i === names.length - 1 || change.isPending} onClick={() => move(i, i + 1)}><ArrowRightIcon aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} disabled={change.isPending} onClick={() => setRemoving(photo.name)}><TrashIcon aria-hidden="true" /></Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <ConfirmDialog
        open={removing !== null} title="Remove this photo?" description="It disappears from the Home page and the file is deleted." confirmLabel="Remove photo"
        onConfirm={() => { if (removing) change.mutate({ remove: removing }); setRemoving(null) }} onClose={() => setRemoving(null)}
      />
    </section>
  )
}

function Editor({ hero, onChange }: { hero: HomeHeroSettings; onChange: (hero: HomeHeroSettings) => void }) {
  const [slides, setSlides] = useState(hero.slides)
  const dirty = JSON.stringify(slides) !== JSON.stringify(hero.slides)
  useLeaveWarning(dirty)
  const feed = useQuery({ queryKey: ['admin', 'home-hero', 'works'], queryFn: () => getFeed('', null) })
  const works = useWallWorks(feed.data?.data)
  const save = useMutation({
    mutationFn: saveHeroSlides,
    onSuccess: (latest) => { onChange(latest); setSlides(latest.slides); toast('The Home page is updated.') },
  })
  const set = (key: Slide['key'], part: Partial<Slide>) => setSlides(slides.map((slide) => (slide.key === key ? { ...slide, ...part } : slide)))
  const shown = slides.filter((slide) => slide.enabled)
  const submit = (event: FormEvent) => { event.preventDefault(); save.mutate(slides) }

  return (
    <>
      <section aria-labelledby="hero-preview">
        <h2 id="hero-preview" className="mb-2 font-semibold">Preview{dirty && <span className="font-normal text-muted-foreground"> · not saved yet</span>}</h2>
        {shown.length > 0 ? (
          // Links do nothing here, so nobody leaves the page with unsaved texts.
          <div className="overflow-hidden rounded-lg border border-border" onClickCapture={(event) => { if ((event.target as Element).closest('a')) { event.preventDefault(); event.stopPropagation() } }}>
            <HeroCarousel preview slides={shown} area="Negros" photos={hero.photos.slice(0, hero.max_photos).map((photo) => photo.url)} works={works} />
          </div>
        ) : <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">All slides are off. Visitors see the short heading above the search.</p>}
      </section>
      <Photos hero={hero} onChange={onChange} />
      <form onSubmit={submit} aria-labelledby="hero-slides" className="grid gap-4">
        <div>
          <h2 id="hero-slides" className="font-semibold">Slides</h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">Write {'{place}'} where the name of the area should appear. Say only what is true: no made-up numbers or reviews.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {slides.map((slide) => (
            <fieldset key={slide.key} className="grid min-w-0 content-start gap-3 rounded-lg border border-border p-4 text-sm">
              <legend className="sr-only">{ABOUT[slide.key].name}</legend>
              <label className="flex min-h-11 items-center gap-3 text-base font-semibold"><input type="checkbox" className="size-5 accent-primary" checked={slide.enabled} onChange={(event) => set(slide.key, { enabled: event.target.checked })} />Show {ABOUT[slide.key].name}</label>
              <p className="text-muted-foreground">{ABOUT[slide.key].note}</p>
              <label className="grid gap-2"><span className="font-medium">Headline</span><input required maxLength={60} value={slide.title} onChange={(event) => set(slide.key, { title: event.target.value })} className={controlClass} /></label>
              <label className="grid gap-2"><span className="font-medium">Headline, second part <Optional /></span><input maxLength={60} value={slide.accent} onChange={(event) => set(slide.key, { accent: event.target.value })} className={controlClass} /></label>
              <label className="grid gap-2"><span className="font-medium">Text</span><textarea required maxLength={160} rows={3} value={slide.text} onChange={(event) => set(slide.key, { text: event.target.value })} className={textareaClass} /></label>
            </fieldset>
          ))}
        </div>
        {save.isError && <FormAlert error={toApiError(save.error)} />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" className="h-11" disabled={!dirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save slides'}</Button>
          {dirty && <Button type="button" variant="outline" size="lg" className="h-11" disabled={save.isPending} onClick={() => setSlides(hero.slides)}>Undo changes</Button>}
        </div>
      </form>
    </>
  )
}

/** The hero guests see on Home: photos, texts and which slides show (WP-9.39). Admins are signed in, so they only see it here. */
export function AdminHomeHeroPage() {
  usePageTitle('Home hero')
  const client = useQueryClient()
  const hero = useQuery({ queryKey: homeHeroKey, queryFn: getHomeHero })
  return (
    <AdminPage title="Home hero" intro="The slides visitors see at the top of the Home page when they are not signed in.">
      {hero.data ? <Editor hero={hero.data} onChange={(data) => client.setQueryData(homeHeroKey, data)} />
        : hero.isError ? <FormAlert error={toApiError(hero.error)} onRetry={() => void hero.refetch()} /> : <SkeletonPanel label="Loading the hero…" lines={6} />}
    </AdminPage>
  )
}

export default AdminHomeHeroPage
