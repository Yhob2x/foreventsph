import { Optional } from '@/components/ui/label-text'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { ShapePicker } from '@/components/supplier/promo/promo-preview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { contentStep, downloadContent, manilaInput, type ContentDetail, type ContentOptions } from '@/lib/admin/content-api'
import { formatDateTime } from '@/lib/admin/format'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { copyToClipboard } from '@/lib/public/share'
import { downloadBlob } from '@/lib/supplier/share-card'
import { toast } from '@/lib/toast'
import { pictureName } from './content-table'
import { FactsList, Methodology } from './data-review'
import { SlidePicker } from './slide-picker'

const box = 'grid min-w-0 gap-4 rounded-lg border border-border p-4 text-sm'

async function copy(text: string, what: string) {
  const copied = await copyToClipboard(text)
  toast(copied ? `${what} copied.` : 'This browser did not allow copying. Select the text and copy it.', copied ? {} : { tone: 'error' })
}

/** An approved post: the stored pictures, the texts to copy, and the record of when and where it was posted. */
export function ContentFinished({ post, options, onSaved }: { post: ContentDetail; options: ContentOptions; onSaved: (post: ContentDetail) => void }) {
  const [shape, setShape] = useState(post.ratio)
  const [slide, setSlide] = useState(1)
  const [plannedFor, setPlannedFor] = useState(post.scheduled_for ? manilaInput(post.scheduled_for) : '')
  const [publishedAt, setPublishedAt] = useState(() => manilaInput(new Date()))
  const [url, setUrl] = useState('')
  const ratios = options.ratios.filter(({ key }) => post.files.some((file) => file.ratio === key))
  const ratio = ratios.find(({ key }) => key === shape) ?? ratios[0]
  const files = post.files.filter((file) => file.ratio === ratio?.key)
  const file = files.find((item) => item.slide === slide) ?? files[0]
  const blocked = post.problems.length > 0

  const download = useMutation({
    mutationFn: async ({ format, slides }: { format: 'png' | 'jpg'; slides: number[] }) => {
      for (const number of slides) downloadBlob(await downloadContent(post.id, ratio.key, number, format), pictureName(post.title, ratio.key, files.length > 1 ? number : null, format))
    },
    onSuccess: (_, { slides }) => toast(slides.length === 1 ? 'Picture downloaded.' : `${slides.length} pictures downloaded.`),
  })
  const plan = useMutation({
    mutationFn: (at: string | null) => contentStep(post.id, 'schedule', { version: post.version, scheduled_for: at }),
    onSuccess: (saved, at) => { if (!at) setPlannedFor(''); toast(at ? 'Date saved. Post it yourself at that time.' : 'Date removed.'); onSaved(saved) },
  })
  const publish = useMutation({
    mutationFn: () => contentStep(post.id, 'publish', { version: post.version, published_at: publishedAt, url: url.trim() || null }),
    onSuccess: (saved) => { setUrl(''); toast('Recorded as published.'); onSaved(saved) },
  })

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start">
      <section aria-label="Picture" className="grid min-w-0 gap-4 lg:order-2">
        {file && <FadeImage key={file.url} src={file.url} alt={post.design.headline} style={{ aspectRatio: `${file.width} / ${file.height}`, maxWidth: file.ratio === 'story' ? '20rem' : undefined }} className="mx-auto w-full rounded-lg border border-border bg-muted object-contain" />}
        {files.length > 1 && file && <SlidePicker slide={file.slide} slides={files.length} onChange={setSlide} />}
        {ratio && <ShapePicker ratios={ratios} value={ratio} onChange={({ key }) => { setShape(key); setSlide(1) }} />}
        {file && (
          <div className="flex flex-wrap gap-3">
            <Button size="lg" disabled={blocked || download.isPending} onClick={() => download.mutate({ format: 'png', slides: [file.slide] })}>{download.isPending ? 'Downloading…' : 'Download PNG'}</Button>
            <Button size="lg" variant="outline" disabled={blocked || download.isPending} onClick={() => download.mutate({ format: 'jpg', slides: [file.slide] })}>Download JPG</Button>
            {files.length > 1 && <Button size="lg" variant="outline" disabled={blocked || download.isPending} onClick={() => download.mutate({ format: 'png', slides: files.map((item) => item.slide) })}>Download all slides</Button>}
          </div>
        )}
        {download.isError && <FormAlert error={withFieldMessage(download.error)} />}
      </section>

      <div className="grid min-w-0 gap-4">
        <section aria-labelledby="caption-heading" className={box}>
          <h2 id="caption-heading" className="text-base font-semibold">Caption</h2>
          <p className="break-words whitespace-pre-line">{post.caption}</p>
          <p className="break-words text-muted-foreground">{post.hashtags.join(' ')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11" onClick={() => void copy([post.caption, post.hashtags.join(' ')].filter(Boolean).join('\n\n'), 'Caption with hashtags')}>Copy caption with hashtags</Button>
            <Button variant="outline" className="h-11" onClick={() => void copy(post.caption, 'Caption')}>Copy caption</Button>
            {post.hashtags.length > 0 && <Button variant="outline" className="h-11" onClick={() => void copy(post.hashtags.join(' '), 'Hashtags')}>Copy hashtags</Button>}
            <Button variant="outline" className="h-11" onClick={() => void copy(post.public_url, 'Link')}>Copy link</Button>
          </div>
        </section>

        {post.status !== 'published' && (
          <form className={box} onSubmit={(event) => { event.preventDefault(); plan.mutate(plannedFor) }}>
            <h2 className="text-base font-semibold">Plan a date</h2>
            <p className="text-muted-foreground">A note for the team. foreventsPh does not post to Facebook by itself.</p>
            <label className="grid gap-2"><span className="font-medium">Planned for (Manila time)</span><input type="datetime-local" required value={plannedFor} onChange={(event) => setPlannedFor(event.target.value)} className={controlClass} /></label>
            {plan.isError && <FormAlert error={withFieldMessage(plan.error)} />}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="outline" className="h-11" disabled={blocked || !plannedFor || plan.isPending}>Save date</Button>
              {post.status === 'scheduled' && <Button type="button" variant="outline" className="h-11" disabled={plan.isPending} onClick={() => plan.mutate(null)}>Remove date</Button>}
            </div>
          </form>
        )}

        <form className={box} onSubmit={(event) => { event.preventDefault(); publish.mutate() }}>
          <h2 className="text-base font-semibold">{post.status === 'published' ? 'Record another publication' : 'Record as published'}</h2>
          <p className="text-muted-foreground">After you posted it on Facebook yourself.</p>
          <label className="grid gap-2"><span className="font-medium">Published at (Manila time)</span><input type="datetime-local" required value={publishedAt} onChange={(event) => setPublishedAt(event.target.value)} className={controlClass} /></label>
          <label className="grid gap-2"><span className="font-medium">Link of the Facebook post <Optional /></span><Input type="url" placeholder="https://www.facebook.com/…" maxLength={500} value={url} onChange={(event) => setUrl(event.target.value)} /></label>
          {publish.isError && <FormAlert error={withFieldMessage(publish.error)} />}
          <Button type="submit" className="h-11 justify-self-start" disabled={publish.isPending || (blocked && post.status !== 'published')}>{publish.isPending ? 'Saving…' : 'Record as published'}</Button>
          {post.publications.length > 0 && (
            <ul className="grid gap-2 border-t border-border pt-3">
              {post.publications.map((item) => (
                <li key={`${item.published_at}-${item.url}`} className="break-words">
                  Facebook, {formatDateTime(item.published_at)}, recorded by {item.by ?? 'an admin'}. {item.url && <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-brand-strong underline">Open post</a>}
                </li>
              ))}
            </ul>
          )}
        </form>

        <section aria-labelledby="data-heading" className={box}>
          <h2 id="data-heading" className="text-base font-semibold">Data in this post</h2>
          <FactsList facts={post.facts} />
          <Methodology methodology={post.methodology} />
        </section>
      </div>
    </div>
  )
}
