import { LoaderIcon } from 'dafyn'

/** Shown while a window over the page is still on its way. */
export function Opening() {
  return (
    <p role="status" className="fixed inset-x-0 top-20 z-50 mx-auto flex w-fit items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-white">
      <LoaderIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> Opening…
    </p>
  )
}
