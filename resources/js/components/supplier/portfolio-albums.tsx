import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownIcon, ArrowUpIcon } from 'dafyn'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { fieldClass } from '@/components/supplier/field-class'
import { AlbumCreditsDialog } from '@/components/supplier/album-credits-dialog'
import { AlbumPhotoPicker } from '@/components/supplier/album-photo-picker'
import { SectionCard } from '@/components/supplier/section-card'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, getBusiness, getServices, servicesKey } from '@/lib/supplier/api'
import { chipClass as chip } from '@/components/ui/chip'
import { attributesKey, getAttributes } from '@/lib/supplier/attributes-api'
import {
  albumsKey, createAlbum, deleteAlbum, getAlbums, isPublicPhoto, itemName, portfolioKey, reorderAlbums, updateAlbum,
  type AlbumInput, type PortfolioAlbum, type PortfolioItem,
} from '@/lib/supplier/portfolio-api'
import { listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toast } from '@/lib/toast'
import { confirmDiscard } from '@/lib/unsaved'

export const selectClass = `h-11 ${fieldClass}`
const control = 'h-11 min-w-11'
const emptyForm: AlbumInput = { title: '', description: null, event_type: null, location: null, event_month: null, category: null, service: null, visibility: 'visible', layout: 'gallery', tags: [] }
const formatMonth = (month: string | null) => month ? new Date(`${month}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' }) : null

/** Event albums (WP-2.10): group photos by event, with its type, place, month and cover. */
/** An emptied description and tags switched off and on again are no change. */
const comparable = (form: AlbumInput) => JSON.stringify({ ...form, description: form.description || null, tags: [...form.tags].sort() })

export function PortfolioAlbums({ businessId, items }: { businessId: string; items: PortfolioItem[] }) {
  const queryClient = useQueryClient()
  const albumsQuery = useQuery({ queryKey: albumsKey(businessId), queryFn: () => getAlbums(businessId) })
  const albums = albumsQuery.data ?? []
  // `start` is the form as it was opened, to notice unsaved changes.
  const [editing, setEditing] = useState<{ album: PortfolioAlbum | null; form: AlbumInput; start: AlbumInput; created?: boolean } | null>(null)
  const [deleting, setDeleting] = useState<PortfolioAlbum | null>(null)
  const [crediting, setCrediting] = useState<PortfolioAlbum | null>(null)
  const refresh = async () => {
    await Promise.all([albumsKey(businessId), portfolioKey(businessId)].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  }
  const save = useMutation({
    mutationFn: ({ album, form }: { album: PortfolioAlbum | null; form: AlbumInput }) =>
      album ? updateAlbum(businessId, album.id, form) : createAlbum(businessId, form),
    // A new album stays open, now as "Edit album", so its photos can be chosen straight away.
    onSuccess: (saved, { album, form }) => {
      // Opened again before the list reloads, the album must show what was just saved.
      queryClient.setQueryData<PortfolioAlbum[]>(albumsKey(businessId), (list) => list?.map((item) => (item.id === saved.id ? saved : item)))
      setEditing(album ? null : { album: saved, form, start: form, created: true })
      if (album) toast('Album saved.')
    },
    onSettled: () => void refresh(), // not awaited: the save is over, so Cancel must work while the lists reload
  })
  const remove = useMutation({
    mutationFn: (albumId: string) => deleteAlbum(businessId, albumId),
    onSuccess: () => { setDeleting(null); toast('Album deleted. Its photos stay in your portfolio.') },
    onSettled: refresh,
  })
  const reorder = useMutation({ mutationFn: (ids: string[]) => reorderAlbums(businessId, ids), onSettled: refresh })

  function open(album: PortfolioAlbum | null) {
    save.reset()
    const form: AlbumInput = album
      ? { title: album.title, description: album.description, event_type: album.event_type, location: album.location, event_month: album.event_month, category: album.category, service: album.service, visibility: album.visibility, cover: album.cover, layout: album.layout, tags: album.tags }
      : emptyForm
    setEditing({ album, form, start: form })
  }

  // The photos of a new album are at the top, above the Save button that was just pressed.
  const dialogTop = useRef<HTMLDivElement>(null)
  useEffect(() => { if (editing?.created) dialogTop.current?.focus() }, [editing?.created])

  const dirty = !!editing && comparable(editing.form) !== comparable(editing.start)
  useLeaveWarning(dirty)

  // A save in progress keeps the dialog open: closing it here would close the next album when the save ends.
  function close() {
    if (!editing || save.isPending) return
    if (!dirty || confirmDiscard()) setEditing(null)
  }

  function move(index: number, direction: -1 | 1) {
    const next = albums.map((album) => album.id)
    const target = index + direction
    if (reorder.isPending || target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    reorder.mutate(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const { form, album } = editing
    // The photo picker saves at once, so the chosen cover may have left the album since; the server refuses such a cover.
    const lostCover = !!form.cover && items.length > 0 && !items.some((item) => item.id === form.cover && item.album === album?.id)
    save.mutate({ album, form: { ...form, ...(lostCover && { cover: null }), title: form.title.trim(), description: form.description?.trim() || null } })
  }

  return (
    <SectionCard id="portfolio-albums" title="Event albums" description="Group photos from one event, like a wedding or a debut. Albums show first on your profile.">
      <div className="mb-4">
        <Button type="button" variant="outline" className="h-11" onClick={() => open(null)}>New album</Button>
      </div>
      {albumsQuery.isPending ? <SkeletonRows label="Loading albums…" rows={2} action /> : !albumsQuery.data ? <FormAlert error={toApiError(albumsQuery.error)} onRetry={() => void albumsQuery.refetch()} /> : albums.length === 0 ? (
        <p className="text-sm text-muted-foreground">No albums yet. Photos without an album show under “More work”.</p>
      ) : (
        <ul aria-label="Albums" className="grid gap-3">
          {albums.map((album, index) => (
            <li key={album.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3">
              <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                <p className="font-medium break-words">{album.title}</p>
                <p className="text-xs text-muted-foreground">
                  {[`${album.items_count} ${album.items_count === 1 ? 'item' : 'items'}`, formatMonth(album.event_month), album.visibility === 'hidden' ? 'Hidden' : null].filter(Boolean).join(' · ')}
                </p>
              </div>
              {/* aria-disabled, not disabled: that would drop the keyboard focus on every move. */}
              <Button type="button" variant="outline" size="icon" className={`${control} aria-disabled:opacity-50`} aria-disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)} aria-label={`Move ${album.title} up`}><ArrowUpIcon aria-hidden="true" /></Button>
              <Button type="button" variant="outline" size="icon" className={`${control} aria-disabled:opacity-50`} aria-disabled={index === albums.length - 1 || reorder.isPending} onClick={() => move(index, 1)} aria-label={`Move ${album.title} down`}><ArrowDownIcon aria-hidden="true" /></Button>
              <Button type="button" variant="outline" className={control} aria-label={`Edit album ${album.title}`} onClick={() => open(album)}>Edit album</Button>
              <Button type="button" variant="ghost" className={control} aria-label={`Credits for ${album.title}`} onClick={() => setCrediting(album)}>Credits</Button>
              <Button type="button" variant="ghost" className={`${control} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete album ${album.title}`} onClick={() => { remove.reset(); setDeleting(album) }}>Delete</Button>
            </li>
          ))}
        </ul>
      )}
      {reorder.isError && <div className="mt-4"><FormAlert error={toApiError(reorder.error)} /></div>}

      <Dialog open={!!editing} onOpenChange={(isOpen) => { if (!isOpen) close() }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader ref={dialogTop} tabIndex={-1} className="scroll-mt-4 outline-none">
            <DialogTitle>{editing?.album ? 'Edit album' : 'New album'}</DialogTitle>
            <DialogDescription>{editing?.created ? 'Album saved. Now choose its photos.' : editing?.album ? 'Choose its photos, then edit the details.' : 'Name the album, save it, then choose its photos.'}</DialogDescription>
          </DialogHeader>
          {editing?.album && <AlbumPhotoPicker businessId={businessId} album={editing.album} albums={albums} items={items} />}
          {editing && (
            <AlbumForm
              businessId={businessId}
              form={editing.form}
              onChange={(form) => setEditing({ ...editing, form })}
              onClean={(fields) => setEditing({ ...editing, form: { ...editing.form, ...fields }, start: { ...editing.start, ...fields } })}
              coverChoices={editing.album ? items.filter((item) => item.album === editing.album?.id && item.type === 'image') : null}
              onSubmit={submit}
              error={save.isError ? withFieldMessage(save.error) : null}
              pending={save.isPending}
              onCancel={close}
            />
          )}
        </DialogContent>
      </Dialog>

      {crediting && <AlbumCreditsDialog businessId={businessId} album={crediting} publicItems={items.filter((item) => item.album === crediting.id && (isPublicPhoto(item) || (item.type === 'video_link' && item.visibility === 'visible' && item.moderation_status === 'approved'))).length} onClose={() => setCrediting(null)} />}
      <Dialog open={!!deleting} onOpenChange={(isOpen) => { if (!isOpen) setDeleting(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this album?</DialogTitle>
            <DialogDescription>{deleting?.title} is removed. Its photos and videos stay in your portfolio.</DialogDescription>
          </DialogHeader>
          {remove.isError && <FormAlert error={toApiError(remove.error)} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button type="button" variant="destructive" size="lg" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              {remove.isPending ? 'Deleting…' : 'Delete album'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  )
}

function AlbumForm({ businessId, form, onChange, onClean, coverChoices, onSubmit, error, pending, onCancel }: {
  businessId: string
  form: AlbumInput
  onChange: (form: AlbumInput) => void
  /** Drops saved choices that are no longer offered; not a change by the user. */
  onClean: (fields: Partial<AlbumInput>) => void
  coverChoices: PortfolioItem[] | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  error: ReturnType<typeof toApiError> | null
  pending: boolean
  onCancel: () => void
}) {
  const business = useQuery({ queryKey: businessKey(businessId), queryFn: () => getBusiness(businessId) })
  const services = useQuery({ queryKey: servicesKey(businessId), queryFn: () => getServices(businessId) })
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const towns = (locations.data ?? []).filter((place) => place.type === 'city' || place.type === 'municipality')
  const details = useQuery({ queryKey: attributesKey(businessId), queryFn: () => getAttributes(businessId) })
  const categories = business.data?.categories.filter((category) => category.is_active) ?? []
  // Saved choices that are no longer offered would show as "Not specified" but still be sent and refused.
  const gone = (value: string | null, offered: { slug: string }[] | undefined) => value !== null && offered !== undefined && !offered.some((item) => item.slug === value)
  // Album tags (WP-2.13): the album category's album details, or every category's when none is chosen (first key wins, like the API).
  const tagFields = (details.data ?? [])
    .filter((item) => form.category === null || item.slug === form.category)
    .flatMap((item) => item.album_attributes)
    .filter((field, index, all) => all.findIndex((other) => other.key === field.key) === index)
  const hasTag = (tag: string) => tagFields.some((field) => field.options.some((option) => tag === `${field.key}:${option.key}`))
  const closed = {
    tags: details.data !== undefined && !form.tags.every(hasTag),
    event_type: gone(form.event_type, eventTypes.data),
    location: gone(form.location, locations.data && towns),
    category: gone(form.category, business.data && categories),
  }
  useEffect(() => {
    if (!closed.event_type && !closed.location && !closed.category && !closed.tags) return
    onClean({
      ...(closed.event_type && { event_type: null }),
      ...(closed.location && { location: null }),
      ...(closed.category && { category: null }),
      ...((closed.category || closed.tags) && { tags: closed.category ? [] : form.tags.filter(hasTag) }),
    })
  }, [closed.event_type, closed.location, closed.category, closed.tags, form, onClean]) // eslint-disable-line react-hooks/exhaustive-deps -- hasTag follows form and closed.tags
  const set = <K extends keyof AlbumInput>(key: K, value: AlbumInput[K]) => onChange({ ...form, [key]: value })
  const toggleTag = (field: (typeof tagFields)[number], option: string) => {
    const tag = `${field.key}:${option}`
    const on = form.tags.includes(tag)
    const others = field.value_type === 'single' ? form.tags.filter((t) => !t.startsWith(`${field.key}:`)) : form.tags.filter((t) => t !== tag)
    set('tags', on ? others : [...others, tag])
  }
  const coverPhoto = coverChoices?.find((item) => item.id === form.cover) ?? coverChoices?.[0]
  const cover = coverPhoto?.image.thumb?.url ?? coverPhoto?.image.card?.url
  const orNull = (value: string) => value === '' ? null : value

  return (
    <form className="grid gap-4" onSubmit={onSubmit}>
      <div className="grid gap-2">
        <Label htmlFor="album-title">Title</Label>
        <Input id="album-title" required maxLength={150} value={form.title} onChange={(event) => set('title', event.target.value)} placeholder="e.g. Santos–Reyes wedding" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="album-description">Description (optional)</Label>
        <textarea id="album-description" maxLength={5000} rows={3} value={form.description ?? ''} onChange={(event) => set('description', event.target.value)} className={`py-2 ${fieldClass}`} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="album-event-type">Event type</Label>
          <select id="album-event-type" className={selectClass} value={form.event_type ?? ''} onChange={(event) => set('event_type', orNull(event.target.value))}>
            <option value="">Not specified</option>
            {(eventTypes.data ?? []).map((type) => <option key={type.slug} value={type.slug}>{type.name}</option>)}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="album-month">Event month</Label>
          <Input id="album-month" type="month" value={form.event_month ?? ''} onChange={(event) => set('event_month', orNull(event.target.value))} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="album-location">Town or city</Label>
          <select id="album-location" className={selectClass} value={form.location ?? ''} onChange={(event) => set('location', orNull(event.target.value))}>
            <option value="">Not specified</option>
            {towns.map((place) => <option key={place.slug} value={place.slug}>{place.name}</option>)}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="album-category">Category</Label>
          <select id="album-category" className={selectClass} value={form.category ?? ''} onChange={(event) => onChange({ ...form, category: orNull(event.target.value), tags: [] })}>
            <option value="">Not specified</option>
            {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
          </select>
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="album-service">Service shown (optional)</Label>
          <select id="album-service" className={selectClass} value={form.service ?? ''} onChange={(event) => set('service', orNull(event.target.value))}>
            <option value="">Not specified</option>
            {(services.data ?? []).map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
          </select>
          {form.service && <p className="text-xs text-muted-foreground">Your plan counts photos in albums linked to a service apart from your portfolio photos.</p>}
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="album-layout">Layout</Label>
          <select id="album-layout" className={selectClass} value={form.layout} onChange={(event) => set('layout', event.target.value as AlbumInput['layout'])}>
            <option value="gallery">Gallery</option>
            <option value="pairs">Before &amp; after</option>
          </select>
          {form.layout === 'pairs' && <p className="text-xs text-muted-foreground">Photos show in pairs, in album order: the 1st is “Before”, the 2nd “After”, and so on. Each pair counts as one photo toward your plan.</p>}
        </div>
        {tagFields.map((field) => (
          <div key={field.key} className="grid gap-1.5 sm:col-span-2">
            <span id={`album-tag-${field.key}`} className="text-sm font-medium">{field.label}</span>
            <div role="group" aria-labelledby={`album-tag-${field.key}`} className="flex flex-wrap gap-2">
              {field.options.map((option) => {
                const on = form.tags.includes(`${field.key}:${option.key}`)
                return <button key={option.key} type="button" aria-pressed={on} className={chip(on)} onClick={() => toggleTag(field, option.key)}>{option.label}</button>
              })}
            </div>
          </div>
        ))}
        {coverChoices && (
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="album-cover">Cover photo</Label>
            <div className="flex items-center gap-3">
              {cover && <img src={cover} alt="" className="size-16 shrink-0 rounded object-cover" />}
              <select id="album-cover" className={selectClass} value={form.cover ?? ''} onChange={(event) => set('cover', orNull(event.target.value))}>
                <option value="">First photo in the album</option>
                {coverChoices.map((item, index) => <option key={item.id} value={item.id}>{itemName(item, index)}</option>)}
              </select>
            </div>
          </div>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-primary" checked={form.visibility === 'visible'} onChange={(event) => set('visibility', event.target.checked ? 'visible' : 'hidden')} />
        Show this album on my public profile
      </label>
      {error && <FormAlert error={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="lg" disabled={pending}>{pending ? 'Saving…' : 'Save album'}</Button>
      </DialogFooter>
    </form>
  )
}
