import { useId, useRef, useState } from 'react'
import { AttachIcon, CloseIcon } from 'dafyn'
import { Button } from '@/components/ui/button'
import { fileSize } from '@/lib/format/file-size'

const MAX_FILES = 3
const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'xlsx']

/** Files for a support message (WP-9.18). The server checks what each file really is. */
export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [problem, setProblem] = useState('')
  const hintId = useId()
  const add = (chosen: File[]) => {
    const wrong = chosen.find((file) => !TYPES.includes(file.name.split('.').pop()!.toLowerCase()))
    const large = chosen.find((file) => file.size > MAX_BYTES)
    setProblem(wrong ? `${wrong.name} is not a file we can take.` : large ? `${large.name} is larger than 10 MB. Choose a smaller one.` : files.length + chosen.length > MAX_FILES ? `Add up to ${MAX_FILES} files to one message.` : '')
    onChange([...files, ...chosen.filter((file) => file !== wrong && file !== large)].slice(0, MAX_FILES))
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button ref={button} type="button" variant="outline" className="h-11 px-4" aria-describedby={hintId} disabled={disabled || files.length >= MAX_FILES} onClick={() => input.current?.click()}><AttachIcon aria-hidden="true" /> Attach files</Button>
        <input ref={input} type="file" multiple hidden aria-label="Files" accept={TYPES.map((type) => `.${type}`).join(',')} onChange={(event) => {
          add([...(event.target.files ?? [])])
          event.target.value = '' // the same file can be chosen again after it was removed
        }} />
        <p id={hintId} className="text-xs text-muted-foreground">Up to {MAX_FILES} files of 10 MB: PDF, JPG, PNG, WebP, Word or Excel.</p>
      </div>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {files.length > 0 && (
        <ul aria-label="Files to send" className="grid gap-1">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex min-h-11 items-center gap-2 rounded-md border border-border pl-3 text-sm">
              <span className="min-w-0 break-all">{file.name}</span><span className="shrink-0 text-xs text-muted-foreground">{fileSize(file.size)}</span>
              <Button type="button" variant="ghost" size="icon" className="ml-auto size-11" disabled={disabled} aria-label={`Remove ${file.name}`} onClick={() => { setProblem(''); onChange(files.filter((_, i) => i !== index)); button.current?.focus() }}><CloseIcon aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
