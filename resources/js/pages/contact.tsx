import { Link } from '@inertiajs/react'
import { HelpChat } from '@/components/help/help-chat'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

// The privacy (DPO) contact is an open owner decision (OD-11); never show an invented address. Notices about an answer link here.
export function ContactPage() {
  usePageTitle('Contact')

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Contact</h1>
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
        A contact address for privacy requests under the Data Privacy Act of 2012 will be published here before launch.
      </p>
    </div>
  )
}

export default ContactPage
