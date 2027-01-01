type Question = { id: string; q: string; a: string; /** Other words people search for. */ words?: string; link?: { href: string; label: string } }
type Topic = { id: string; title: string; items: readonly Question[] }

/**
 * Every answer of the help page (WP-9.34). Only what the app does today: change the answer in the same work package
 * as the feature. Use the button names as they are on the screen, and never a price or a limit that a plan sets.
 */
const TOPICS = [
  { id: 'getting-started', title: 'Getting started', items: [
    { id: 'what-is-it', q: 'What is foreventsPh?', a: 'A place to find event suppliers in Negros, look at their work and message them. The agreement and the payment are between you and the supplier.', words: 'about booking' },
    { id: 'free', q: 'Is it free for customers?', a: 'Yes. Browsing, sending inquiries and posting event requests are free. You pay the supplier for their service, not foreventsPh.', words: 'cost fee price' },
    { id: 'need-account', q: 'Do I need an account?', a: 'Not to browse or send an inquiry. You need one to save suppliers, post an event request and compare proposals.', words: 'register sign up login' },
    { id: 'places', q: 'Which places do you cover?', a: 'We are starting in City of Kabankalan and nearby towns in southern Negros Occidental. Other cities and towns in Negros will follow.', words: 'town city area location bacolod' },
    { id: 'no-google', q: 'I have no Google account. What can I do?', a: 'You can browse and send inquiries without any account. To sign in, or to list a business, you need a Google account. It is free, and you can make one with an email address you already have.', words: 'sign in login gmail password' },
  ] },
  { id: 'customers', title: 'Customer guide', items: [
    { id: 'find-supplier', q: 'How do I find a supplier for my date and budget?', a: 'Open Explore suppliers and choose a service. Then use Filter for your town, event date and budget. Suppliers who marked your date as not available are left out. Many profiles also have a Calendar tab: press a date there to ask about it.', words: 'search filter', link: { href: '/?view=suppliers', label: 'Explore suppliers' } },
    { id: 'verified-meaning', q: 'What does Verified mean?', a: 'We checked proof that the business is real. It is not a promise about the quality of the work. The badge cannot be bought.', words: 'verify badge safe legit scam trust' },
    { id: 'message-or-offers', q: 'Should I send a message or ask for offers?', a: 'Message a supplier when you already like their work. Use Ask for offers when you want to compare: you describe your event once, and suppliers that fit answer with a price. You need an account for it. They do not see your name, phone or email until you accept an offer or share your contact.', words: 'compare proposal quotation request inquiry', link: { href: '/account/event-requests/new', label: 'Ask for offers' } },
    { id: 'plan-event', q: 'How can I plan my event here?', a: 'Make a plan with a checklist, a budget, a timeline and your suppliers. It is private until you decide to share it. You need an account.', words: 'planner checklist budget guests', link: { href: '/event-planner', label: 'See the event planner' } },
    { id: 'pay-supplier', q: 'How do I pay a supplier?', a: 'You agree on it with the supplier. foreventsPh does not take that payment. Before you pay, ask for a written agreement with the date, the price and what is included.', words: 'down payment deposit gcash booking reserve' },
  ] },
  { id: 'inquiries', title: 'Inquiries', items: [
    { id: 'where-is-my-inquiry', q: 'Where can I see the inquiry I sent?', a: 'If you were signed in, it is under Inquiries in your account, with the answers. If you were not signed in, there is no list: the supplier answers in Messenger, or to the mobile number or email you gave.', words: 'reply answer message', link: { href: '/account/inquiries', label: 'Your inquiries' } },
    { id: 'no-reply', q: 'The supplier does not answer. What now?', a: 'Suppliers answer by themselves, so we cannot promise a time. Check Messenger, also under message requests. If you hear nothing after two days, message another supplier, or use Ask for offers to reach several at once.', words: 'reply response waiting', link: { href: '/account/event-requests/new', label: 'Ask for offers' } },
    { id: 'messenger-did-not-open', q: 'Messenger did not open. Was my inquiry sent?', a: 'Yes, if the page says “Your inquiry is sent”: the supplier sees it in foreventsPh. Messenger is an extra way to talk. Use Open Messenger, and if the message box is empty, use Copy message and paste it. In Messenger it is sent only when you tap Send there.', words: 'facebook chat popup' },
    { id: 'lead-or-job', q: 'For suppliers: what are inquiries, leads and open jobs?', a: 'An inquiry is a customer who wrote to you. A lead is an event request that we matched to your services and area. An open job is an event request where the customer lets other verified suppliers apply. You answer leads and open jobs with an offer.', words: 'matched request proposal apply' },
    { id: 'no-leads', q: 'For suppliers: why do I get no leads?', a: 'A lead needs a customer with an event that fits. Leads normally go to verified businesses. Check that your categories and service areas are complete, and that you did not mark the date as not available.', words: 'matched customers none' },
  ] },
  { id: 'suppliers', title: 'Supplier guide', items: [
    { id: 'list-business', q: 'How do I list my business?', a: 'Continue with Google, name your business, and follow the steps under Go live. Have these ready: the link of your Facebook Page or profile, a profile picture and a cover photo.', words: 'register join sign up supplier vendor', link: { href: '/supplier/register', label: 'List your business' } },
    // BR-110
    { id: 'listing-cost', q: 'What does it cost to list a business?', a: 'You can start on the Free plan, and every plan receives customer inquiries. Paid plans give you more photos and extra tools.', words: 'price fee free' },
    { id: 'review-time', q: 'How long does the check take?', a: 'We usually check a profile within one working day, and proof for the Verified badge within three working days. You see the result in foreventsPh. We also email you when your profile is online or when something must change.', words: 'waiting pending approval review how long' },
    { id: 'not-found', q: 'Why can customers not find me?', a: 'Your profile must be online: a draft, a profile that waits for our check and a paused profile are not shown. You also need a category, a service area and a Facebook link. Customers who search for a date you marked as not available do not see you.', words: 'invisible hidden search not showing' },
    { id: 'refused-profile', q: 'My profile was not approved. What now?', a: 'Your dashboard shows the reason. Change what it asks for, then submit the profile again. If you think the decision is wrong, use Ask for a review.', words: 'rejected refused declined unpublished' },
  ] },
  { id: 'profile', title: 'Your profile', items: [
    { id: 'change-profile', q: 'How do I change my name, categories or towns?', a: 'Open your profile and press Edit profile info. Save each section. Customers see most changes right away. A new name or Facebook link hides the Verified badge until we check the business again.', words: 'edit update area address link' },
    { id: 'preview', q: 'Can I see my profile before it is online?', a: 'Yes. Open your profile and press Preview my profile. Only you and your team can open it. It shows what customers will see; photos do not open there.', words: 'preview look draft' },
    { id: 'personal-facebook', q: 'Do I need a Facebook Page?', a: 'No. The link of your personal Facebook profile works too. Customers message you there in Messenger, so use a profile you read often.', words: 'messenger link fb' },
    { id: 'pause', q: 'Can I take my profile offline for a while?', a: 'Yes. Press Edit profile info, open Manage business and press Pause my profile. Customers cannot find you, and nothing is deleted. You put it back online yourself.', words: 'pause hide vacation close stop' },
    { id: 'second-business', q: 'Can I list a second business?', a: 'Yes. Press Edit profile info, open Manage business and use Add another business. Each business has its own photos, plan and inquiries.', words: 'another multiple brand' },
  ] },
  { id: 'portfolio', title: 'Photos and videos', items: [
    { id: 'which-photos', q: 'Which photos can I upload?', a: 'JPEG, PNG, WebP and HEIC (iPhone), up to 50 MB each. Show your own work, and ask the people in the photo first. We make smaller copies for the web and do not keep your original files, so keep your own.', words: 'picture image size format file' },
    { id: 'albums', q: 'What is an album?', a: 'Photos of one event together, like a wedding or a debut. Albums show first on your profile. Open Manage photos and press New album.', words: 'group gallery' },
    { id: 'hidden-photo', q: 'Why is one of my photos hidden?', a: 'You hid it, your plan has room for fewer photos, or an admin removed it. Manage photos shows which one it is. Photos over the limit of your plan are not deleted: hide or delete others, or choose a plan with more photos.', words: 'limit missing removed disappeared' },
    { id: 'videos', q: 'Can I add a video?', a: 'Yes, as a link from YouTube, Vimeo or Facebook. Open Manage photos and press Add video link. A video counts as one photo of your plan.', words: 'youtube reel clip' },
    { id: 'upload-fails', q: 'My photo does not upload. What can I do?', a: 'Check that it is a JPEG, PNG, WebP or HEIC file of at most 50 MB, and that your connection works. Try one photo at a time. If a HEIC photo cannot be opened, save it as JPEG on your phone first.', words: 'error failed problem picture' },
  ] },
  { id: 'offers', title: 'Services and packages', items: [
    { id: 'service-or-package', q: 'Should I add a service or a package?', a: 'A service is one thing you do, like photo coverage. A package is a ready-made offer with a name, a price and a list of what is included. Customers compare packages first. You can add both.', words: 'difference add product' },
    { id: 'price-type', q: 'Which kind of price should I choose?', a: 'Fixed price when it is always the same. Price range or Starting at when it depends on the event. Custom quotation when you must know the details first. The final price is what you and the customer agree on.', words: 'cost amount quotation' },
    { id: 'whole-event', q: 'What is a whole-event package?', a: 'For organizers who bring all the suppliers for one price. Choose Whole-event package in the package form and the kind of event. It then also shows under Full packages.', words: 'organizer coordinator full package', link: { href: '/full-packages', label: 'See full packages' } },
    { id: 'dates', q: 'How do I say that I am fully booked on a date?', a: 'Open Calendar, press the date and choose Unavailable. Customers who search for that date no longer see you, unless they ask to see every supplier, and you get no leads for it. Mark the dates you can take as Available: those come first in a search. If you take more than one event a day, say how many under the calendar and add each booking: the date becomes Unavailable by itself when it is full.', words: 'calendar unavailable availability busy' },
  ] },
  { id: 'verification', title: 'Verification', items: [
    // BR-021, BR-026
    { id: 'get-verified', q: 'How does my business get verified?', a: 'Open Verification on your business profile and send proof that your business is real. An admin checks it and decides. The Verified badge is never sold.', words: 'verify badge verification' },
    { id: 'which-proof', q: 'What proof can I send?', a: 'At least one file or link. For example a business permit, a receipt or contract from a past event, or your business page. Files can be PDF, JPEG, PNG or WebP, up to 10 MB each. Do not send a passport, driver’s license, PhilSys or other government ID.', words: 'verify document permit dti requirements id' },
    { id: 'verification-refused', q: 'My verification was refused. What now?', a: 'Open Verification. It shows the reason, and you can send new proof there. Your profile can stay online without the badge.', words: 'verify rejected more information' },
    { id: 'badge-gone', q: 'Why did my Verified badge disappear?', a: 'You changed your business name or Facebook link, or an admin took the badge back. Open Verification to see the status and send proof again if it asks for it.', words: 'verify lost removed' },
  ] },
  { id: 'plan', title: 'Plans and payment', items: [
    { id: 'pro-benefits', q: 'What does a paid plan add?', a: 'The Plan page compares the plans line by line. A paid plan gives more room for photos and more tools. It never changes your normal place in search.', words: 'pro subscription upgrade premium ranking' },
    { id: 'pay-plan', q: 'How do I pay, and when does my plan start?', a: 'Open Plan and choose the plan. Pay the way the page shows, then send a picture of the receipt. We check each payment by hand, and the plan starts when we confirm it. If the page shows no way to pay, plans are not open yet: do not send money.', words: 'gcash receipt subscription activate' },
    { id: 'cancel-plan', q: 'How do I cancel?', a: 'Open Plan and press Cancel plan. The plan stays on until the end of the time you paid for.', words: 'stop subscription end' },
    { id: 'plan-ends', q: 'What happens when my plan ends?', a: 'Your business returns to the Free plan and stays online. Photos and service areas over the Free limits are hidden, not deleted. They come back when you upgrade again.', words: 'expire renew downgrade subscription' },
    { id: 'refund', q: 'Can I get a refund?', a: 'It depends on the case. The Terms say when money is returned. To ask, write to us under “Not answered? Ask us.” with the date and amount of the payment.', words: 'money back return', link: { href: '/terms', label: 'Read the Terms' } },
  ] },
  { id: 'account', title: 'Account and privacy', items: [
    { id: 'who-sees-contact', q: 'Who sees my number and email?', a: 'A supplier sees them when you send that supplier an inquiry, accept an offer or share your contact. They are never on a public page.', words: 'privacy phone personal data', link: { href: '/privacy', label: 'Privacy Notice' } },
    { id: 'my-data', q: 'How do I download or delete my data?', a: 'Open your account. Under Your data you can download a copy, and under Delete account you can delete it. Your account details are erased after 30 days.', words: 'remove close account privacy', link: { href: '/account', label: 'Your account' } },
    { id: 'suspended', q: 'My account is suspended. What can I do?', a: 'Sign in as usual. The page shows the reason and a button to ask for a review. A person looks at it again.', words: 'blocked banned locked' },
    { id: 'report', q: 'How do I report something that is wrong?', a: 'Use Report on the photo, the message or the shared plan, or Report this profile at the bottom of a supplier’s page. An admin checks it.', words: 'scam fake abuse stolen copyright' },
  ] },
  { id: 'problems', title: 'Problems', items: [
    { id: 'no-emails', q: 'I do not get emails from foreventsPh.', a: 'Look in your spam folder. We send email only for important things, like a new offer, an answer to your inquiry or a decision about your business. Everything else is under the bell at the top when you are signed in.', words: 'notification missing' },
    { id: 'page-fails', q: 'A page does not load or a button does nothing.', a: 'Check your connection, then load the page again. If it still fails, tell us below which page it was and what you pressed.', words: 'error bug broken slow offline' },
  ] },
] as const satisfies readonly Topic[]

export const HELP_TOPICS: readonly Topic[] = TOPICS
export type HelpId = (typeof TOPICS)[number]['items'][number]['id']

/** The topics with only the questions that hold every word of the search. */
export function searchHelp(text: string): readonly Topic[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return HELP_TOPICS
  return HELP_TOPICS
    .map((topic) => ({ ...topic, items: topic.items.filter((item) => {
      const all = `${topic.title} ${item.q} ${item.a} ${item.words ?? ''}`.toLowerCase()
      return words.every((word) => all.includes(word))
    }) }))
    .filter((topic) => topic.items.length > 0)
}

const COMMON: HelpId[] = ['free', 'need-account', 'listing-cost', 'get-verified', 'places']
/** The few answers on the About page and at the top of the Help window (WP-9.15). */
export const COMMON_QUESTIONS = COMMON.map((id) => HELP_TOPICS.flatMap((topic) => topic.items).find((item) => item.id === id)!)
