import { usePageTitle } from '@/hooks/use-page-title'

/**
 * The legal texts are drafts awaiting owner and legal approval (consent version draft-v1).
 * This page says so honestly instead of showing invented terms.
 */
export function LegalPendingPage({ title }: { title: string }) {
  usePageTitle(title)

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-4 text-muted-foreground">
        The foreventsPh {title} is being finalised and will be published here before launch.
      </p>
    </div>
  )
}
