import type { ReactNode } from 'react'
import { Link } from '@inertiajs/react'
import { usePageTitle } from '@/hooks/use-page-title'

// DRAFT legal text (OD-11): written from MASTER_BLUEPRINT §14, BUSINESS_RULES and the implemented API.
// Not legally reviewed. Real users wait for legal sign-off.
const UPDATED = '31 December 2026'

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">foreventsPh {title}</h1>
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
    For privacy questions and requests, write to <a href="mailto:foreventsph@gmail.com" className="font-medium text-brand-strong underline-offset-4 hover:underline">foreventsph@gmail.com</a>.
  </p>
)

export function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <section>
        <h2>1. What foreventsPh is</h2>
        <p>
          foreventsPh helps people find event suppliers in City of Kabankalan and the rest of Negros, see their work and send
          them inquiries. foreventsPh does not take bookings or payments between customers and suppliers, and is not a party
          to any agreement between them. An inquiry is not a booking. Suppliers can pay foreventsPh for a plan or a featured
          week (section 8).
        </p>
        <p>
          By creating an account you accept these terms. They also apply when you send an inquiry without an account. You must
          be at least 18 years old. If you are younger, ask a parent or guardian to use foreventsPh for you.
        </p>
      </section>
      <section>
        <h2>2. Accounts</h2>
        <p>You sign in with your Google account, keep it secure and use your real name. You can download your data and delete your account on your account page at any time.</p>
        <p>If you have a supplier account:</p>
        <ul>
          <li>The business information, services, packages and prices you publish must be true and kept up to date.</li>
          <li>You may upload only photos you own or have permission to use. If people can be recognized in them, you need their permission too.</li>
          <li>Your photos and texts stay yours. You allow foreventsPh to store them, resize them and show them on foreventsPh and in link previews while they are published. We use them in our own social media posts only if you agree to that separately.</li>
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
          decisions are recorded with a reason. You can read the reason, and for most decisions you can ask us once to review it.
        </p>
        <p>
          If you see something false, copied or harmful, use the Report button. If your photo is used without your
          permission, report it or write to us in the Help chat, and we will check it.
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
        <h2>8. Plans, payments and refunds</h2>
        <p>This section is for suppliers. Customers pay nothing to foreventsPh.</p>
        <ul>
          <li><strong>Price:</strong> the Free plan costs nothing. The price of a paid plan, for a month or a year, and what it includes are on your plan page before you pay. A price change never affects a period you already paid for.</li>
          <li><strong>Paying:</strong> you pay the way your plan page shows and send a picture of the receipt. We check each payment by hand, and the plan starts when we confirm it. If we cannot confirm a payment, we tell you why.</li>
          <li><strong>Free trial:</strong> when we offer one, you can use it once. You give no payment details, and it ends by itself.</li>
          <li><strong>Renewal:</strong> nothing renews or is charged by itself. We remind you before a paid period ends. If you pay early, the new period is added after the days you still have.</li>
          <li><strong>If you do not renew:</strong> a paid plan stays on for a few more days, until the date on your plan page. Then your business returns to the Free plan. Photos and places over the Free limits are hidden, not deleted.</li>
          <li><strong>Cancelling:</strong> you can cancel at any time on your plan page. The plan stays on until the end of the period you paid for.</li>
          <li><strong>Refunds for a plan:</strong> we return your money if you paid twice or too much, if you paid and we could not start the plan, or if we stop offering the plan during a period you paid for; then we return the part you could not use. We do not otherwise refund a period that has started, also when you cancel early.</li>
          <li><strong>Featured weeks:</strong> you can ask for a refund on your plan page until the week starts. If your week did not run because we confirmed the payment late or cancelled it, you can choose another week or a refund. We do not refund a week that has started to run.</li>
          <li><strong>Asking for a refund:</strong> write to us in the Help chat with the date and amount of the payment. When a refund ends a plan or a featured week early, we tell you.</li>
          <li>Paying does not make a business “Verified” and does not change the normal order of results.</li>
        </ul>
        <p>Nothing here takes away a right to a refund that Philippine law gives you.</p>
      </section>
      <section>
        <h2>9. Responsibility</h2>
        <p>
          Arrangements, prices and payments for an event are between customers and suppliers. foreventsPh is provided as it is and is
          not responsible for a supplier's services or a customer's conduct, as far as Philippine law allows. We work to keep
          it running, but we cannot promise that it is always available or free of errors.
        </p>
        <p>
          Before you pay a supplier, check who you deal with and agree in writing on the price, the date and what happens if
          one of you cancels. If something goes wrong, talk to each other first. You can report the supplier or customer to us.
          Nothing in these terms takes away your rights as a consumer.
        </p>
      </section>
      <section>
        <h2>10. Changes and contact</h2>
        <p>
          We will post changes to these terms on this page with a new date. We announce important changes on
          foreventsPh before they start. These terms follow the laws of the Philippines, and its courts decide disputes.
        </p>
        <p>For questions about these terms, use the Help chat on the <Link href="/contact" className="font-medium text-brand-strong underline-offset-4 hover:underline">Contact page</Link>.</p>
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
          <li><strong>Customers with an account:</strong> your name, email and Google account ID when you sign in with Google, and an optional mobile number.</li>
          <li><strong>Messages and quotations:</strong> what customers and suppliers write to each other here, and the quotations suppliers make, with the customer's name.</li>
          <li><strong>Help chats:</strong> what you write to foreventsPh support and the files you attach.</li>
          <li><strong>Event plans:</strong> what you and the people you invite write in a plan, the email addresses you invite, the guest list with the names and details you enter about your guests, and the private documents you add.</li>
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
          <li>To check payments for plans and featured weeks.</li>
          <li>To tell you about replies, offers, payments and decisions, in the app and sometimes by email.</li>
          <li>To count visits and searches, so suppliers and we can see what is useful. These counts do not show who you are.</li>
          <li>To keep foreventsPh secure and stop spam.</li>
        </ul>
        <p>
          We use your data because you agreed to it, because we need it for the service you asked for, because the law requires
          it, or because we need it to keep foreventsPh safe. You can take back your agreement at any time by deleting your
          account or writing to us. That does not change what was already shared before.
        </p>
        <p>A computer chooses which suppliers fit an event request, by service, place, date, number of guests and budget. It does not judge customers.</p>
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
          <li>A help chat is private: only you and foreventsPh administrators can open it and its files.</li>
          <li>Google handles sign-in. Photos suppliers publish may be stored in foreventsPh's Google Drive. An email provider delivers our emails. Messenger is run by Meta: what you send there follows Meta's privacy policy.</li>
          <li>These companies may keep data on computers outside the Philippines.</li>
          <li>We give data to the authorities only when the law requires it.</li>
          <li>We do not sell personal data, show outside ads, or use outside analytics tools. Featured places are paid for by suppliers and labelled.</li>
        </ul>
      </section>
      <section>
        <h2>5. Photos</h2>
        <p>Before photos are shown, we make web copies without the hidden location and camera data. The original file is deleted after that.</p>
      </section>
      <section>
        <h2>6. How long we keep it (proposed)</h2>
        <ul>
          <li>Account and contact details: while the account exists, plus 30 days after a deletion request.</li>
          <li>Inquiries, messages and event requests: 12 months after the event date, then made anonymous. This also applies to inquiries sent without an account, and to those a supplier keeps after you delete your account. An inquiry without an event date: 12 months after it was sent.</li>
          <li>Event plans: while your account exists. A deleted plan is erased after 30 days.</li>
          <li>Deleted businesses: contact details, texts, services, packages and photo files are erased after 30 days. The business name and payment records, with their receipts, stay.</li>
          <li>Verification proof: deleted 90 days after the decision.</li>
          <li>Notices in the app: 90 days after you read them, or 180 days if you do not.</li>
          <li>Payment records and receipts: as long as Philippine tax law requires. The exact period is not decided yet.</li>
          <li>Reports, admin decisions and the record of admin actions: the period is not decided yet.</li>
          <li>Raw IP addresses in server logs: 30 days or less, to be set on the server before launch.</li>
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
          You have the right to be informed, to see your data, to correct it, to have it deleted or blocked, to object to how it
          is used, to get a copy you can take with you, and to be paid for harm caused by wrong use of it. You can complain to the
          National Privacy Commission.
        </p>
        <p>
          You can download your data and delete your account yourself on your account page. For anything else, also when you have
          no account, write to our privacy contact (section 1).
        </p>
        <p>
          If a customer put your name on a guest list or a photo shows you, you have the same rights. Accounts are for people
          of 18 and older. Event photos and guest lists can include children: whoever adds them needs permission from a parent
          or guardian, and a parent or guardian can ask us to remove them.
        </p>
      </section>
      <section>
        <h2>9. Security</h2>
        <p>
          We limit access to personal data and record admin actions. If a breach puts your data at risk, we will notify the
          National Privacy Commission and the people affected within 72 hours, as the law requires.
        </p>
      </section>
      <section>
        <h2>10. Changes</h2>
        <p>We will post changes to this notice on this page with a new date, and announce important changes on foreventsPh.</p>
      </section>
    </LegalPage>
  )
}
