import { Link } from '@inertiajs/react'
import { HelpChat } from '@/components/help/help-chat'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

// The privacy contact was chosen by the owner (OD-11, 2026-12-31). Notices about an answer link here.
export function ContactPage() {
  usePageTitle('Contact')

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Contact</h1>
      <h2 className="mt-8 text-lg font-semibold">Questions for a supplier</h2>
      <p className="mt-2 text-muted-foreground">Open the supplier’s profile and use the inquiry button to message them directly. Answers to inquiries you sent while signed in are in your account.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild className="h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/account/inquiries">Your inquiries</Link></Button>
      </div>
      <h2 className="mt-8 mb-4 text-lg font-semibold">Questions for foreventsPh</h2>
      <HelpChat />
      <h2 className="mt-8 text-lg font-semibold">Privacy requests</h2>
      <p className="mt-2 text-muted-foreground">
        To see, correct or delete your personal data under the Data Privacy Act of 2012, write to <a href="mailto:foreventsph@gmail.com" className="font-medium text-brand-strong underline-offset-4 hover:underline">foreventsph@gmail.com</a>. With an account, you can also download your data and delete the account on your account page.
      </p>
    </div>
  )
}

export default ContactPage
