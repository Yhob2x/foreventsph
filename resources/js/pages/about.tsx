import { Link } from '@inertiajs/react'
import { usePageTitle } from '@/hooks/use-page-title'

// Copy comes only from confirmed blueprint/UI-guideline wording; owner to review before launch (WP-1.11).
export function AboutPage() {
  usePageTitle('About')

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">About foreventsPh</h1>
      <p className="mt-4 text-lg">Discover trusted event suppliers. Showcase your work. Connect with customers.</p>
      <p className="mt-4 text-muted-foreground">
        foreventsPh helps people planning events find local event suppliers, see their work and contact them directly.
        We start in City of Kabankalan, then the rest of Negros.
      </p>

      <h2 className="mt-10 text-lg font-semibold">Planning an event</h2>
      <p className="mt-2 text-muted-foreground">
        Browse supplier portfolios, services and packages by category and location. When you find a supplier you like,
        send them an inquiry and continue the conversation in Messenger. foreventsPh does not take bookings or payments.
      </p>
      <p className="mt-4"><Link href="/?view=suppliers" className="font-medium text-brand-strong underline-offset-4 hover:underline">Explore suppliers</Link></p>

      <h2 className="mt-10 text-lg font-semibold">Running an event business</h2>
      <p className="mt-2 text-muted-foreground">
        Build a business profile, show your best work, list your services and packages, and receive inquiries from customers.
      </p>
      <p className="mt-4"><Link href="/supplier/register" className="font-medium text-brand-strong underline-offset-4 hover:underline">List your business</Link></p>

      <h2 className="mt-10 text-lg font-semibold">What “Verified” means</h2>
      <p className="mt-2 text-muted-foreground">
        foreventsPh reviewed proof that this business actively provides event services. This is not a guarantee of service quality.
        The Verified badge is never sold.
      </p>
    </div>
  )
}

export default AboutPage
