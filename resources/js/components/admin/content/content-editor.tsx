import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { DrawnPreview } from '@/components/drawn-preview'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ShapePicker } from '@/components/supplier/promo/promo-preview'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import {
  contentKey, contentStep, drawContentPreview, listContentTemplates, missingFilters, refreshContent, updateContent, writeCaption,
  type ContentDesign, type ContentDetail, type ContentFilters, type ContentOptions, type DesignText, type RatioKey,
} from '@/lib/admin/content-api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'
import { FactsList, LeftOut, Methodology } from './data-review'
import { FiltersForm } from './filters-form'
import { LookFields } from './look-fields'
import { PhotoChoice } from './photo-choice'
import { SlidePicker } from './slide-picker'

type Form = { title: string; template: string; ratio: RatioKey; design: ContentDesign; caption: string; caption_style: string; hashtags: string }
const FIELD_LABEL: Record<DesignText, string> = { headline: 'Headline', subtitle: 'Subtitle', description: 'Description', cta: 'Call to action', footer: 'Footer' }

const toForm = (post: ContentDetail): Form => ({
  title: post.title, template: post.template.id, ratio: post.ratio, design: post.design, caption: post.caption, caption_style: post.caption_style, hashtags: post.hashtags.join(' '),
})
const tags = (text: string) => [...new Set(text.split(/[\s,]+/).filter(Boolean).map((tag) => (tag.startsWith('#') ? tag : `#${tag}`)))]

function Part({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-lg border border-border">
      <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold"><h2 className="inline text-base">{title}</h2></summary>
      <div className="grid gap-4 border-t border-border p-4">{children}</div>
    </details>
  )
}

/** Other data for the same post. The admin's own words stay. */
function DataDialog({ post, options, onSaved, onClose }: { post: ContentDetail; options: ContentOptions; onSaved: (post: ContentDetail) => void; onClose: () => void }) {
  const type = options.types.find(({ key }) => key === post.type)!
  const [filters, setFilters] = useState<ContentFilters>(post.filters)
  const missing = missingFilters(type, filters)
  const read = useMutation({ mutationFn: () => refreshContent(post.id, { version: post.version, filters }), onSuccess: (saved) => { toast('The post shows the new data.'); onSaved(saved) } })
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !read.isPending) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Read the data again</DialogTitle><DialogDescription>Names and figures are replaced with what is recorded now. Texts you wrote yourself stay.</DialogDescription></DialogHeader>
        <FiltersForm type={type} options={options} filters={filters} onChange={setFilters} />
        <LeftOut methodology={post.methodology} filters={filters} onChange={setFilters} />
        {read.isError && <FormAlert error={withFieldMessage(read.error)} />}
        <DialogFooter>
          <Button variant="outline" size="lg" disabled={read.isPending} onClick={onClose}>Cancel</Button>
          <Button size="lg" disabled={read.isPending || missing.length > 0} onClick={() => read.mutate()}>{read.isPending ? 'Reading…' : 'Use this data'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Texts, look, photos and caption of a post that is not approved yet, beside the picture as the server draws it. */
export function ContentEditor({ post, options, onSaved }: { post: ContentDetail; options: ContentOptions; onSaved: (post: ContentDetail) => void }) {
  const [form, setForm] = useState(() => toForm(post))
  const [slide, setSlide] = useState(1)
  const [readingData, setReadingData] = useState(false)
  const [rewriting, setRewriting] = useState<string | null>(null)
  const templates = useQuery({ queryKey: [...contentKey, 'templates'], queryFn: listContentTemplates })
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(post))
  useLeaveWarning(dirty)

  const { design } = form
  const template = templates.data?.find(({ id }) => id === form.template) ?? post.template
  const layout = options.layouts.find(({ key }) => key === template.layout)!
  const fits = (templates.data ?? []).filter((item) => options.layouts.find(({ key }) => key === item.layout)?.shapes.includes(post.facts.shape))
  const ratios = options.ratios.filter(({ key }) => layout.ratios.includes(key))
  const ratio = ratios.find(({ key }) => key === form.ratio) ?? ratios[0]
  const slides = layout.key === 'educational_carousel' ? design.points.filter((point) => point.trim()).length + 2 : 1
  const shownSlide = Math.min(slide, slides)
  const edit = (changes: Partial<Form>) => setForm((all) => ({ ...all, ...changes }))
  const draw = (changes: Partial<ContentDesign>) => setForm((all) => ({ ...all, design: { ...all.design, ...changes } }))
  const accept = (saved: ContentDetail) => { setForm(toForm(saved)); onSaved(saved) }

  // Without photos beyond the room of the template: the server leaves them out too.
  const input = { template: form.template, ratio: ratio.key, slide: shownSlide, design: { ...design, photos: design.photos.slice(0, layout.photos) } }
  const save = useMutation({
    mutationFn: async (submit: boolean) => {
      const saved = dirty ? await updateContent(post.id, { ...form, ratio: ratio.key, design: input.design, hashtags: tags(form.hashtags), version: post.version }) : post
      // Saved even when the next step fails, so its version is kept.
      if (dirty) accept(saved)
      return submit ? contentStep(post.id, 'submit', { version: saved.version }) : saved
    },
    onSuccess: (saved, submit) => { accept(saved); toast(submit ? 'Sent for review.' : 'Draft saved.') },
  })
  const write = useMutation({
    mutationFn: (style: string) => writeCaption(post.id, { style, headline: design.headline, subtitle: design.subtitle }),
    onSuccess: ({ caption, hashtags }, style) => edit({ caption, caption_style: style, hashtags: hashtags.join(' ') }),
  })

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start">
      <section aria-label="Preview" className="grid min-w-0 gap-4 lg:sticky lg:top-20 lg:order-2">
        <div className="mx-auto w-full" style={{ maxWidth: ratio.key === 'story' ? '20rem' : undefined }}>
          <DrawnPreview input={input} ratio={ratio} alt={`Preview: ${design.headline}`} queryKey={(settled) => [...contentKey, 'preview', post.id, post.methodology.generated_at, settled]} draw={(settled) => drawContentPreview(post.id, settled)} />
        </div>
        {slides > 1 && <SlidePicker slide={shownSlide} slides={slides} onChange={setSlide} />}
        <ShapePicker ratios={ratios} value={ratio} onChange={({ key }) => edit({ ratio: key })} />
      </section>

      <div className="grid min-w-0 gap-4">
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Name in the library</span><Input value={form.title} maxLength={150} onChange={(event) => edit({ title: event.target.value })} /></label>

        <Part title="Text on the picture">
          {layout.fields.filter((name): name is DesignText => name in FIELD_LABEL).map((name) => (
            <label key={name} className="grid gap-1.5 text-sm">
              <span className="flex justify-between gap-2"><span className="font-medium">{FIELD_LABEL[name]}</span><span className="text-muted-foreground tabular-nums">{design[name].length}/{options.limits[name]}</span></span>
              {name === 'description'
                ? <textarea rows={3} value={design[name]} maxLength={options.limits[name]} onChange={(event) => draw({ [name]: event.target.value })} className={textareaClass} />
                : <Input value={design[name]} maxLength={options.limits[name]} onChange={(event) => draw({ [name]: event.target.value })} />}
            </label>
          ))}
          {layout.fields.includes('points') && (
            <fieldset className="grid gap-2 text-sm">
              <legend className="mb-1 font-medium">Tips</legend>
              {design.points.map((point, i) => (
                // The place is what a tip is known by; two can have the same text while typing.
                // oxlint-disable-next-line react/no-array-index-key
                <div key={i} className="flex gap-2">
                  <Input aria-label={`Tip ${i + 1}`} value={point} maxLength={options.limits.point_length} onChange={(event) => draw({ points: design.points.map((other, j) => (j === i ? event.target.value : other)) })} />
                  <Button variant="outline" className="h-11" aria-label={`Remove tip ${i + 1}`} onClick={() => draw({ points: design.points.filter((_, j) => j !== i) })}>Remove</Button>
                </div>
              ))}
              {design.points.length < options.limits.points && <Button variant="outline" className="h-11 justify-self-start" onClick={() => draw({ points: [...design.points, ''] })}>Add a tip</Button>}
            </fieldset>
          )}
        </Part>

        <Part title="Template and colors">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Template</span>
            <select value={form.template} onChange={(event) => edit({ template: event.target.value })} className={controlClass}>
              {!fits.some(({ id }) => id === form.template) && <option value={form.template}>{post.template.name}</option>}
              {fits.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <LookFields options={options} layout={layout.key} look={design} onChange={draw} stats={post.facts.stats} />
        </Part>

        {layout.photos > 0 && <Part title="Photos"><PhotoChoice content={post} max={layout.photos} chosen={design.photos} onChange={(photos) => draw({ photos })} /></Part>}

        <Part title="Data" open={false}>
          <FactsList facts={post.facts} />
          <Methodology methodology={post.methodology} />
          <Button variant="outline" className="h-11 justify-self-start" disabled={dirty} onClick={() => setReadingData(true)}>Change or refresh data</Button>
          {dirty && <p className="text-sm text-muted-foreground">Save your changes first.</p>}
        </Part>

        <Part title="Facebook caption">
          <div className="grid gap-1.5 text-sm">
            <label htmlFor="caption-style" className="font-medium">Style</label>
            <select id="caption-style" value={form.caption_style} disabled={write.isPending} onChange={(event) => setRewriting(event.target.value)} className={controlClass}>
              {options.caption_styles.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
            <Button variant="outline" className="h-11 justify-self-start" disabled={write.isPending} onClick={() => setRewriting(form.caption_style)}>{write.isPending ? 'Writing…' : 'Write the caption again'}</Button>
          </div>
          {write.isError && <FormAlert error={withFieldMessage(write.error)} />}
          <label className="grid gap-1.5 text-sm"><span className="font-medium">Caption</span><textarea rows={9} value={form.caption} maxLength={5000} onChange={(event) => edit({ caption: event.target.value })} className={textareaClass} /></label>
          <label className="grid gap-1.5 text-sm"><span className="font-medium">Hashtags</span><Input value={form.hashtags} onChange={(event) => edit({ hashtags: event.target.value })} /></label>
        </Part>

        {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-background px-4 py-3 sm:mx-0 sm:px-0">
          <Button size="lg" variant={dirty ? 'default' : 'outline'} disabled={!dirty || save.isPending} onClick={() => save.mutate(false)}>{save.isPending ? 'Saving…' : 'Save draft'}</Button>
          {(post.status !== 'in_review' || dirty) && <Button size="lg" variant={dirty ? 'outline' : 'default'} disabled={save.isPending} onClick={() => save.mutate(true)}>Send for review</Button>}
          <p role="status" className="text-sm text-muted-foreground max-sm:sr-only">{dirty ? (post.status === 'in_review' ? 'Saving takes the post out of review.' : 'You have unsaved changes.') : ''}</p>
        </div>
      </div>

      {readingData && <DataDialog post={post} options={options} onClose={() => setReadingData(false)} onSaved={(saved) => { setReadingData(false); accept(saved) }} />}
      <ConfirmDialog
        open={rewriting !== null} isSafe title="Write the caption again?" description="The caption and hashtags below are replaced. Nothing is saved until you save the draft." confirmLabel="Write caption"
        onConfirm={() => { write.mutate(rewriting!); setRewriting(null) }} onClose={() => setRewriting(null)}
      />
    </div>
  )
}
