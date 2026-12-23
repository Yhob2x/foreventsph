import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { addVideoLink } from '@/lib/supplier/portfolio-api'

/** Add a YouTube, Vimeo or Facebook video link (BR-068: links only, no uploads). It uses one portfolio slot. */
export function VideoLinkDialog({ businessId, open, onOpenChange, onAdded }: { businessId: string; open: boolean; onOpenChange: (open: boolean) => void; onAdded: () => void }) {
  const [url, setUrl] = useState('')
  const [caption, setCaption] = useState('')
  const [rights, setRights] = useState(false)
  const add = useMutation({
    mutationFn: () => addVideoLink(businessId, url.trim(), caption.trim(), rights),
    onSuccess: () => {
      setUrl('')
      setCaption('')
      setRights(false)
      onAdded()
      onOpenChange(false)
    },
  })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    add.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { add.reset(); onOpenChange(next) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a video link</DialogTitle>
          <DialogDescription>Paste a YouTube, Vimeo or Facebook video link. It counts toward your plan’s portfolio limit.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor="video-url">Video link</Label>
            <Input id="video-url" type="url" required maxLength={500} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="video-caption">Caption (optional)</Label>
            <Input id="video-caption" maxLength={300} value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="e.g. Same-day edit" />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" required checked={rights} onChange={(event) => setRights(event.target.checked)} className="mt-1" />
            <span>I own or have permission to show this video, and I have consent from the people shown (for example, clients and identifiable guests) to publish it.</span>
          </label>
          {add.isError && <FormAlert error={withFieldMessage(add.error)} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" size="lg" disabled={add.isPending}>{add.isPending ? 'Adding…' : 'Add video'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
