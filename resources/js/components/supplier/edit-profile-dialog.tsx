import { useQuery } from '@tanstack/react-query'
import { CloseIcon } from 'dafyn'
import { Tabs } from 'radix-ui'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AttributesSection } from '@/components/supplier/attributes-section'
import { AddAnotherSection, PauseSection } from '@/components/supplier/business-controls'
import { CategoriesSection, ServiceAreasSection } from '@/components/supplier/category-area-sections'
import { ContactSection } from '@/components/supplier/contact-section'
import { DeleteBusinessSection } from '@/components/supplier/delete-business-section'
import { DetailsSection } from '@/components/supplier/details-section'
import { SelectionSection } from '@/components/supplier/selection-section'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Business } from '@/lib/supplier/api'
import { attributesKey, getAttributes } from '@/lib/supplier/attributes-api'
import type { listCategories, listEventTypes, PublicLocation } from '@/lib/taxonomy/public'
import { UnsavedContext, confirmDiscard } from '@/lib/unsaved'

type Props = {
  business: Business
  categories: Awaited<ReturnType<typeof listCategories>>
  eventTypes: Awaited<ReturnType<typeof listEventTypes>>
  places: PublicLocation[]
}

type OnUnsaved = (tab: string, id: string, unsaved: boolean) => void

/** The tab that holds a section, by the heading id that `?edit=` names. */
function tabOf(section: string) {
  if (section.startsWith('attributes-')) return 'attributes'
  return ['pause', 'another-business', 'delete-business'].includes(section) ? 'manage' : section
}

/** Stays mounted while another tab is open, so text typed here is not lost. */
function Panel({ value, open, onUnsaved, children }: { value: string; open: boolean; onUnsaved: OnUnsaved; children: ReactNode }) {
  const sections = useMemo(() => ({ add: (id: string) => onUnsaved(value, id, true), delete: (id: string) => onUnsaved(value, id, false) }), [value, onUnsaved])
  return (
    <Tabs.Content
      value={value}
      forceMount
      hidden={!open}
      // The window is the box, so its sections have none.
      className="min-h-0 min-w-0 flex-1 scroll-pb-24 overflow-y-auto px-5 pt-5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-6 [&>section]:rounded-none [&>section]:border-0 [&>section]:p-0 [&>section+section]:mt-6 [&>section+section]:border-t [&>section+section]:pt-6"
    >
      <UnsavedContext value={sections}>{children}</UnsavedContext>
    </Tabs.Content>
  )
}

function Editor({ business, categories, eventTypes, places, section, unsaved, onUnsaved }: Props & { section: string; unsaved: string[]; onUnsaved: OnUnsaved }) {
  const [chosen, setChosen] = useState(tabOf(section))
  const list = useRef<HTMLDivElement>(null)
  const details = useQuery({ queryKey: attributesKey(business.id), queryFn: () => getAttributes(business.id) })
  const hasDetails = details.data ? details.data.some((category) => category.attributes.length > 0) : details.isError

  const tabs: { value: string; label: string; body: ReactNode }[] = [
    { value: 'details', label: 'Business details', body: <DetailsSection business={business} /> },
    { value: 'contact', label: 'Contact and links', body: <ContactSection business={business} places={places} /> },
    { value: 'categories', label: 'Categories', body: <CategoriesSection business={business} categories={categories} /> },
    ...(hasDetails ? [{ value: 'attributes', label: 'Category details', body: <AttributesSection business={business} /> }] : []),
    { value: 'service-areas', label: 'Service areas', body: <ServiceAreasSection business={business} places={places} /> },
    {
      value: 'event-types',
      label: 'Events you serve',
      body: (
        <SelectionSection
          businessId={business.id}
          kind="event-types"
          title="Events you serve"
          description="Helps customers planning a specific event find you."
          options={eventTypes.map((e) => ({ slug: e.slug, label: e.name }))}
          initial={business.event_types.map((e) => e.slug)}
          max={null}
          emptyText="No event types are available yet."
        />
      ),
    },
    {
      value: 'manage',
      label: 'Manage business',
      body: <><PauseSection business={business} /><AddAnotherSection /><DeleteBusinessSection business={business} /><div className="h-6" /></>,
    },
  ]
  const open = tabs.some((tab) => tab.value === chosen) ? chosen : 'details'

  // On a phone the tabs scroll sideways: keep the open one in view.
  useEffect(() => {
    list.current?.querySelector('[data-state=active]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [open])

  return (
    <Tabs.Root value={open} onValueChange={setChosen} orientation="vertical" className="flex min-h-0 flex-1 flex-col sm:flex-row">
      <Tabs.List ref={list} aria-label="Profile sections" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border p-2 sm:w-52 sm:flex-col sm:overflow-x-visible sm:overflow-y-auto sm:border-r sm:border-b-0 sm:p-3">
        {tabs.map((tab) => (
          <Tabs.Trigger
            key={tab.value}
            value={tab.value}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-left text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[state=active]:bg-accent data-[state=active]:font-semibold data-[state=active]:text-brand-strong"
          >
            {tab.label}
            {unsaved.some((key) => key.startsWith(`${tab.value}/`)) && <span title="Not saved yet" className="size-2 shrink-0 rounded-full bg-brand"><span className="sr-only">, not saved yet</span></span>}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((tab) => <Panel key={tab.value} value={tab.value} open={tab.value === open} onUnsaved={onUnsaved}>{tab.body}</Panel>)}
    </Tabs.Root>
  )
}

/** "Edit profile info": one section at a time, opened at `section` (a heading id without "-heading"); null is closed. */
export function EditProfileDialog({ section, onClose, ...data }: Props & { section: string | null; onClose: () => void }) {
  const { business } = data
  const [unsaved, setUnsaved] = useState<string[]>([])
  const [onUnsaved] = useState<OnUnsaved>(() => (tab: string, id: string, dirty: boolean) => setUnsaved((keys) => {
    const others = keys.filter((key) => key !== `${tab}/${id}`)
    return dirty ? [...others, `${tab}/${id}`] : others
  }))

  // Start at the section the supplier asked for, not in Business name, where the first key would replace the name.
  const startAtSection = (event: Event) => {
    event.preventDefault()
    const heading = document.getElementById(`${section}-heading`)
    if (!heading) return (event.currentTarget as HTMLElement).focus()
    heading.tabIndex = -1
    // Focused only to move the reader there; it is not interactive, so no focus box.
    heading.classList.add('outline-none')
    heading.focus({ preventScroll: true })
    heading.scrollIntoView?.({ block: 'nearest' })
  }

  return (
    <Dialog open={section !== null} onOpenChange={(open) => { if (!open && (unsaved.length === 0 || confirmDiscard())) onClose() }}>
      <DialogContent showCloseButton={false} className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl" onOpenAutoFocus={startAtSection}>
        <DialogHeader className="shrink-0 flex-row items-start gap-2 border-b border-border py-4 pr-2 pl-5 sm:pl-6">
          <div className="grid min-w-0 flex-1 gap-1.5">
            <DialogTitle className="text-lg">Edit profile info</DialogTitle>
            <DialogDescription>Save each section before you close. {business.status === 'published' ? 'Customers see changes right away.' : business.paused ? 'Customers see them when you put your profile back online.' : 'Customers see your profile after it is reviewed and published.'}</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="-mt-2 size-11 shrink-0" aria-label="Close"><CloseIcon aria-hidden="true" /></Button>
          </DialogClose>
        </DialogHeader>
        {section !== null && <Editor {...data} section={section} unsaved={unsaved} onUnsaved={onUnsaved} />}
      </DialogContent>
    </Dialog>
  )
}
