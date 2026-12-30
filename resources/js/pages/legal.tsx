import type { ReactNode } from 'react'
import { Link } from '@inertiajs/react'
import { usePageTitle } from '@/hooks/use-page-title'

// DRAFT legal text (OD-11): written from MASTER_BLUEPRINT §14, BUSINESS_RULES and the implemented API.
// Not legally reviewed. Real users wait for owner and legal sign-off and a named privacy contact.
const UPDATED = '30 December 2026'

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">foreventsPh {title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Draft, last updated {UPDATED}</p>
      <p role="note" className="mt-6 rounded-lg border border-border bg-muted p-4 text-sm">
        <strong>Draft, pending legal review.</strong> This text has not been reviewed by a lawyer yet and may change
        before foreventsPh opens to the public.
      </p>
      <div className="mt-8 grid gap-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1 [&_p]:mt-2 [&_p]:text-muted-foreground [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-muted-foreground">
        {children}
      </div>
    </div>
  )
}

const contactLine = (
  <p>
    Our privacy contact will be published on the <Link href="/contact" className="font-medium text-brand-strong underline-offset-4 hover:underline">Contact page</Link> before launch.
  </p>
)

export function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <section>
        <h2>1. What foreventsPh is</h2>
        <p>
          foreventsPh helps people find event suppliers in City of Kabankalan and the rest of Negros, see their work and send
          them inquiries. foreventsPh does not take bookings or payments and is not a party to any agreement between a
          customer and a supplier. An inquiry is not a booking.
        </p>
      </section>
      <section>
        <h2>2. Supplier accounts</h2>
        <ul>
          <li>You sign in with your Google account and keep it secure.</li>
          <li>The business information, services, packages and prices you publish must be true and kept up to date.</li>
          <li>You may upload only photos you own or have permission to use.</li>
          <li>A public profile needs a link to your Facebook Page or profile, because customers continue the conversation with you in Messenger.</li>
          <li>You reply to inquiries yourself and are responsible for the services you agree to provide.</li>
        </ul>
      </section>
      <section>
        <h2>3. Verification</h2>
        <p>
          “Verified” means foreventsPh reviewed proof that the business actively provides event services. It is not a
          guarantee of service quality, and the badge is never sold. We do not ask for government ID for verification.
        </p>
      </section>
      <section>
        <h2>4. Sending an inquiry</h2>
        <p>
          When you send an inquiry, foreventsPh saves it and shares it with that supplier only, as you agree in the form.
          Your message is then copied so you can paste and send it in the supplier's Messenger. Send honest inquiries only;
          we limit how many can be sent and filter spam.
        </p>
        <p>
          Marking a supplier as selected in an event plan is a note for yourself. It is not a booking, and the supplier is
          not told.
        </p>
      </section>
      <section>
        <h2>5. Not allowed</h2>
        <ul>
          <li>False, misleading or copied business information, photos or prices.</li>
          <li>Fake inquiries, spam, or collecting other users' contact details.</li>
          <li>Illegal, offensive or harmful content.</li>
          <li>Trying to break, overload or get around the security of foreventsPh.</li>
        </ul>
      </section>
      <section>
        <h2>6. Moderation</h2>
        <p>
          foreventsPh may review, hide or remove content and suspend businesses or accounts that break these terms. Admin
          decisions are recorded with a reason.
        </p>
      </section>
      <section>
        <h2>7. Rankings and promotion</h2>
        <p>
          Search results are not sold. Any paid promotion will be clearly labeled and does not change the normal order of
          results. foreventsPh shows no ratings or reviews yet.
        </p>
      </section>
      <section>
        <h2>8. Responsibility</h2>
        <p>
          Arrangements, prices and payments are between customers and suppliers. foreventsPh is provided as it is and is
          not responsible for a supplier's services or a customer's conduct, as far as Philippine law allows.
        </p>
      </section>
      <section>
        <h2>9. Changes and contact</h2>
        <p>We will post changes to these terms on this page. These terms follow the laws of the Philippines.</p>
        {contactLine}
      </section>
    </LegalPage>
  )
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy Notice">
      <section>
        <h2>1. Who we are</h2>
        <p>
          foreventsPh is an event supplier discovery platform for City of Kabankalan and Negros. We handle personal data under
          the Philippine Data Privacy Act of 2012 (Republic Act 10173).
        </p>
        {contactLine}
      </section>
      <section>
        <h2>2. What we collect</h2>
        <ul>
          <li><strong>Suppliers:</strong> your name, email and Google account ID when you sign in with Google; the business details, contact links, photos, services and packages you enter.</li>
          <li><strong>Verification:</strong> the proof that your business is active, which you choose to send. We never ask for government ID.</li>
          <li><strong>Payments:</strong> the receipt picture you send for a plan or a featured week, and its reference number if you enter it.</li>
          <li><strong>Customers sending an inquiry:</strong> your name, an optional email or mobile number, your preferred contact method, event details and message, plus your consent with its time and wording version.</li>
          <li><strong>Customers asking for offers (event requests):</strong> the services you need, event type, date, town, number of guests, an optional budget and notes, plus your consent with its time and wording version. You need an account for this.</li>
          <li><strong>Event plans:</strong> what you and the people you invite write in a plan, and the email addresses you invite.</li>
          <li><strong>Security:</strong> a scrambled (hashed) form of your IP address to stop spam and abuse, and records of admin actions.</li>
        </ul>
      </section>
      <section>
        <h2>3. Why we use it</h2>
        <ul>
          <li>To run supplier accounts and show public business profiles.</li>
          <li>To deliver your inquiry to the supplier you chose.</li>
          <li>To send your event request to suppliers that fit it, so they can make you an offer.</li>
          <li>To verify that businesses are real.</li>
          <li>To keep foreventsPh secure and stop spam.</li>
        </ul>
      </section>
      <section>
        <h2>4. Who can see it</h2>
        <ul>
          <li>Supplier business profiles are public, showing only what the supplier chooses to publish.</li>
          <li>A customer's contact and event details are never public. Who gets them depends on what you send:</li>
          <li><strong>An inquiry</strong> goes to one supplier only, the one you chose, with your name, contact details and event details.</li>
          <li><strong>An event request (“Ask for offers”)</strong> goes to several suppliers: a limited number of matching suppliers for each service you ask for. If one declines, another can get it. They see the services, event type, date, town, number of guests, a budget range and your notes. They do not see your name, phone or email. We hide phone numbers and email addresses we find in your notes, but please do not write any there.</li>
          <li>If you also let other suppliers apply, verified suppliers who offer those services can see the same event details without your notes. A supplier who applies then sees your notes too.</li>
          <li>After an event request, a supplier gets your name, email and mobile number only when you accept its offer or choose to share them with it.</li>
          <li>An event plan is private to you and the people you invite. If you publish it, others see and may copy the version you previewed, under the name you chose. It never includes your event date, notes, spending or people. If you unpublish it, copies already made stay with their owners.</li>
          <li>A payment receipt is private: only the business owner and foreventsPh administrators can open it.</li>
          <li>Google handles sign-in. Messenger is run by Meta: what you send there follows Meta's privacy policy.</li>
          <li>We do not sell personal data, show ads, or use outside analytics tools.</li>
        </ul>
      </section>
      <section>
        <h2>5. Photos</h2>
        <p>Before photos are shown, we remove hidden location and camera data and keep the original file private.</p>
      </section>
      <section>
        <h2>6. How long we keep it (proposed)</h2>
        <ul>
          <li>Account and contact details: while the account exists, plus 30 days after a deletion request.</li>
          <li>Inquiries, messages and event requests: 12 months after the event date, then made anonymous. This also applies to inquiries sent without an account, and to those a supplier keeps after you delete your account. An inquiry without an event date: 12 months after it was sent.</li>
          <li>Event plans: while your account exists. A deleted plan is erased after 30 days.</li>
          <li>Deleted businesses: contact details, texts, services, packages and photo files are erased after 30 days. The business name and payment records, with their receipts, stay.</li>
          <li>Verification proof: deleted 90 days after the decision, unless the decision is disputed.</li>
          <li>Raw IP addresses in logs: 30 days or less.</li>
        </ul>
      </section>
      <section>
        <h2>7. Cookies and this device</h2>
        <p>
          We use only the cookies needed to sign you in and protect forms. If you install foreventsPh on your phone, app files
          are saved on your device so it opens quickly. Your last five searches are kept in your browser only; you can clear them
          in the search box.
        </p>
      </section>
      <section>
        <h2>8. Your rights</h2>
        <p>
          You can ask to access, correct, delete or get a copy of your personal data, and object to how it is used. You can
          also complain to the National Privacy Commission. Send requests to our privacy contact once it is published.
        </p>
      </section>
      <section>
        <h2>9. Security</h2>
        <p>
          We limit access to personal data and record admin actions. If a breach puts your data at risk, we will notify the
          National Privacy Commission within 72 hours, as the law requires.
        </p>
      </section>
      <section>
        <h2>10. Changes</h2>
        <p>We will post changes to this notice on this page with a new date.</p>
      </section>
    </LegalPage>
  )
}
