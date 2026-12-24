import { Link } from '@inertiajs/react'
import { BadgeCheckIcon, ChevronDownIcon, LockIcon, MapPinIcon, MegaphoneIcon, WalletIcon } from 'dafyn'
import type { ComponentType, SVGProps } from 'react'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'

// Copy states only what the app does and the owner's confirmed rules (business rule numbers beside each); owner to review before launch (WP-1.11).
const CUSTOMER_STEPS = [
  { title: 'Browse real work', text: 'Look through supplier photos, services and packages by category and town.' },
  { title: 'Message a supplier', text: 'Send an inquiry from their profile, then continue the conversation in Messenger. You do not need an account.' },
  { title: 'Or post one event request', text: 'Tell us your date, town and the services you need. Matching suppliers can send you proposals.' },
  { title: 'Compare and choose', text: 'See the proposals side by side, then arrange the details directly with the supplier you choose.' },
]
const SUPPLIER_STEPS = [
  { title: 'Sign in with Google', text: 'Create your business profile with your categories, service areas and Facebook Page.' },
  { title: 'Show your best work', text: 'Add photos, albums, services and packages.' },
  { title: 'Get published', text: 'An admin checks your profile before customers can see it. You can also apply for the Verified badge.' },
  { title: 'Receive inquiries and leads', text: 'Answer customers, send proposals and see how many people view your profile.' },
]

const PROMISES: { icon: ComponentType<SVGProps<SVGSVGElement>>; title: string; text: string }[] = [
  // BR-021, BR-026
  { icon: BadgeCheckIcon, title: 'What “Verified” means', text: 'We checked proof that the business really provides event services. This is not a guarantee of service quality. The Verified badge is never sold.' },
  // BR-170, BR-171
  { icon: LockIcon, title: 'Who sees your contact details', text: 'When you send an inquiry, that supplier sees the contact details you enter. When you post an event request, suppliers do not see your name, phone or email until you accept their proposal or choose to share them.' },
  // BR-250, BR-251
  { icon: MegaphoneIcon, title: 'Paid spots are labeled', text: 'Suppliers can pay for a featured spot. We always label it, and it never changes the order of the normal results.' },
  // BR-185
  { icon: WalletIcon, title: 'You deal directly with the supplier', text: 'foreventsPh does not take bookings or payments. Confirm the price, date and payment with the supplier.' },
]

const QUESTIONS = [
  { q: 'Is it free for customers?', a: 'Yes. Browsing, sending inquiries and posting event requests are free. You pay the supplier for their service, not foreventsPh.' },
  { q: 'Do I need an account?', a: 'Not to browse or send an inquiry. You need one to save suppliers, post an event request and compare proposals.' },
  // BR-110
  { q: 'What does it cost to list a business?', a: 'You can start on the Free plan, and every plan receives customer inquiries. Paid plans give you more photos and extra tools.' },
  { q: 'Which places do you cover?', a: 'We are starting in City of Kabankalan. Other cities and towns in Negros will follow.' },
]

function Steps({ id, title, steps, action }: { id: string; title: string; steps: { title: string; text: string }[]; action: { href: string; label: string; primary?: boolean } }) {
  return (
    <section aria-labelledby={id} className="flex flex-col rounded-xl border border-border p-5 sm:p-8">
      <h2 id={id} className="text-2xl font-semibold tracking-tight text-balance">{title}</h2>
      <ol className="mt-6 grid gap-6">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-sm font-semibold text-brand-strong tabular-nums">{index + 1}</span>
            <div>
              <h3 className="font-semibold leading-8">{step.title}</h3>
              <p className="text-pretty text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-auto pt-8">
        <Button asChild size="lg" variant={action.primary ? 'default' : 'outline'} className="w-full sm:w-auto"><Link href={action.href}>{action.label}</Link></Button>
      </div>
    </section>
  )
}

export function AboutPage() {
  usePageTitle('About')

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <header className="max-w-3xl">
        <h1 className="font-semibold text-brand-strong">About foreventsPh</h1>
        <p className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl sm:leading-tight">
          <span className="block">Discover trusted event suppliers.</span> <span className="block">Showcase your work.</span> <span className="block">Connect with customers.</span>
        </p>
        <p className="mt-5 text-lg text-pretty text-muted-foreground">
          foreventsPh helps people planning weddings, birthdays, debuts and other events find local suppliers, see their work and contact them directly.
        </p>
        <p className="mt-5 flex items-start gap-2 font-medium"><MapPinIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" /> We start in City of Kabankalan, then the rest of Negros.</p>
      </header>

      <div className="mt-12 grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Steps id="planning-heading" title="Planning an event" steps={CUSTOMER_STEPS} action={{ href: '/?view=suppliers', label: 'Explore suppliers', primary: true }} />
        <Steps id="business-heading" title="Running an event business" steps={SUPPLIER_STEPS} action={{ href: '/supplier/register', label: 'List your business' }} />
      </div>

      <section aria-labelledby="promises-heading" className="mt-16">
        <h2 id="promises-heading" className="text-2xl font-semibold tracking-tight">What you can count on</h2>
        <ul className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <Icon aria-hidden="true" className="size-7 shrink-0 text-brand" />
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-pretty text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="questions-heading" className="mt-16 max-w-3xl">
        <h2 id="questions-heading" className="text-2xl font-semibold tracking-tight">Common questions</h2>
        <div className="mt-6 divide-y divide-border border-y border-border">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDownIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="pb-5 text-pretty text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}

export default AboutPage
