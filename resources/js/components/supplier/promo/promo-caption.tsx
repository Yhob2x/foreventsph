import { useId, useState } from 'react'
import { fieldClass } from '@/components/supplier/field-class'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { copyToClipboard } from '@/lib/public/share'
import { cn } from '@/lib/utils'

/** Ready-to-paste caption under the design. Free on every plan; the supplier's own changes stay until they rebuild it. */
export function PromoCaption({ built }: { built: string }) {
  const id = useId()
  const [edited, setEdited] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const text = edited ?? built

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${id}-caption`}>Caption</Label>
      <textarea id={`${id}-caption`} rows={7} value={text} aria-describedby={`${id}-caption-hint`} className={cn(fieldClass, 'py-2')}
        onChange={(event) => { setEdited(event.target.value); setStatus('') }} />
      <p id={`${id}-caption-hint`} className="text-xs text-muted-foreground">Paste it with your picture on Facebook. It is made from your design and profile; change it as you like.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="lg" onClick={() => void copyToClipboard(text).then((copied) => setStatus(copied ? 'Caption copied.' : 'Copy did not work here. Select the caption and copy it.'))}>Copy caption</Button>
        {edited !== null && edited !== built && (
          <Button type="button" variant="ghost" size="lg" onClick={() => { setEdited(null); setStatus('Caption made again from your design.') }}>Start over</Button>
        )}
      </div>
      <p role="status" className="text-sm empty:hidden">{status}</p>
    </div>
  )
}
