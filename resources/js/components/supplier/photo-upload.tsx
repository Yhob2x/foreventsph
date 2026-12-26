import { UploadIcon } from 'dafyn'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Upload } from '@/hooks/use-photo-uploads'
import { IMAGE_ACCEPT } from '@/lib/supplier/prepare-image'
import { cn } from '@/lib/utils'

const STATUS_TEXT: Record<Upload['status'], string> = { waiting: 'Waiting', uploading: 'Uploading…', done: 'Uploaded', failed: 'Failed' }

export const formatBytes = (bytes: number) => bytes < 1024 * 1024
  ? `${(bytes / 1024).toFixed(0)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(2)} MB`

/** The area to choose or drop photos. The real file input lies invisibly over it, so tap, keyboard and screen readers work as usual. */
export function PhotoDrop({ id, disabled, onFiles }: { id: string; disabled: boolean; onFiles: (files: File[]) => void }) {
  const [dragging, setDragging] = useState(false)
  return (
    <div
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      // Always handled here: a file the page does not take would open in the browser and leave the page.
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        if (!disabled && event.dataTransfer.files.length > 0) onFiles([...event.dataTransfer.files])
      }}
      className={cn('relative grid min-h-36 place-content-center justify-items-center gap-2 rounded-lg border-2 border-dashed border-input p-4 text-center text-sm transition-colors has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
        dragging ? 'border-primary bg-brand-subtle' : disabled ? 'opacity-50' : 'hover:bg-muted/50')}
    >
      <UploadIcon aria-hidden="true" className="size-6 text-muted-foreground" />
      <p aria-hidden="true"><span className="font-semibold text-brand-strong">Choose photos</span> or drag them here</p>
      <input
        id={id} type="file" title="" multiple accept={IMAGE_ACCEPT} disabled={disabled} className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:pointer-events-none"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])]
          event.target.value = ''
          onFiles(chosen)
        }}
      />
    </div>
  )
}

/** One chosen photo with its progress, and what to do when it failed or is not wanted. */
export function UploadTile({ upload, busy, onRetry, onRemove }: { upload: Upload; busy: boolean; onRetry: () => void; onRemove: () => void }) {
  return (
    <li className="grid content-start gap-1">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground">
        {upload.preview
          ? <img src={upload.preview} alt={`Preview of ${upload.file.name}`} onLoad={(event) => URL.revokeObjectURL(event.currentTarget.src)} className="size-full object-cover" />
          : 'Preview after upload'}
      </div>
      <span className="min-w-0 truncate">{upload.file.name} · {formatBytes(upload.file.size)}</span>
      <span className={upload.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}>
        {STATUS_TEXT[upload.status]}{upload.error ? `: ${upload.error}` : ''}
      </span>
      {upload.status === 'uploading' && (
        <span aria-hidden="true" className="flex items-center gap-2 tabular-nums">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${upload.progress ?? 0}%` }} /></span>
          {upload.progress ?? 0}%
        </span>
      )}
      {!busy && upload.status === 'failed' && (
        <Button type="button" variant="outline" className="h-11 px-3 md:h-8" aria-label={`Try ${upload.file.name} again`} onClick={onRetry}>Try again</Button>
      )}
      {!busy && upload.status !== 'done' && (
        <Button type="button" variant="ghost" className="h-11 px-3 md:h-8" aria-label={`Do not upload ${upload.file.name}`} onClick={onRemove}>Remove</Button>
      )}
    </li>
  )
}

/** Permission and consent for the photos; the server refuses an upload without it. */
export function RightsCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-start gap-3 text-sm">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
      <span>I own or have permission to use these images, and I have consent from the people shown (for example, clients in before-and-after photos and identifiable guests) to publish them.</span>
    </label>
  )
}

export const PAUSED_TEXT = 'You can upload 10 photos a minute. The rest continue by themselves in a minute. Keep this page open.'
