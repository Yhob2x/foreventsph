# Generic-design ("AI slop") audit

Date: 2027-01-02. Method: every page was viewed, and the source was searched for gradients, blur, animation, shadows and hard-coded colors.

## Verdict

The product does not look machine-made. Most of the usual signs are absent. Three places read like a template, and none of them blocks a user.

## Searched for and not found

| Pattern | Result |
|---|---|
| Decorative gradients | None. All gradients sit behind white text on a photo, or soften the edge of a scrolling row. |
| Glass effects | Blur appears only behind open windows, and on the buttons over a photo. |
| Endless animation | Three spinners, for waiting. The home slides never move by themselves (checked for 10 seconds). |
| Invented statistics or testimonials | None. Counts are hidden at zero, and admin reports say "Not enough data". |
| Decorative dashboard charts | None found. |
| Random colors | One hard-coded color in the whole interface (`plan-slide.tsx:37`), a pennant. |

## Findings

### G1. The Event planner page is built like a product landing page (P4)
- **What looks generic:** a hero with an example card, three equal "ways" cards, a grid of six icons, and a grey "Ready to begin?" band that repeats the hero button. [Page](screenshots/event-planner-1440.webp).
- **Why it is a problem:** the page explains a tool instead of showing it. The last band adds no information.
- **Remove:** the "Ready to begin?" band.
- **Replace:** nothing now. If the page is reworked later, show a real example plan instead of the six icons.
- **Simplest professional alternative:** hero, the three ways (they answer a real question), and a plain list of what a plan contains.
- **Effort:** S. No user failed here, so this is optional.

### G2. About opens with a slogan (P4)
- **What looks generic:** "Discover trusted event suppliers. Showcase your work. Connect with customers." Three short commands, for two different audiences. [Page](screenshots/about-1440.webp).
- **Why it is a problem:** the sentence below it says the same in plain words, and better.
- **Replace with:** that sentence as the headline. Fix V5 in the same change.
- **Effort:** S. Ask the owner, because it is brand copy.

### G3. The same five questions appear on About, Contact and Help (P4)
- **Why it is a problem:** repeated content, and three places to keep correct.
- **Remove:** the list from About, with a link to Help instead. Keep it on Contact, where it saves a message.
- **Effort:** S.

## Looks generic, but should stay
- **Pennants on Home and the planner.** They refer to fiesta decorations, are drawn for this brand and mark the product's own places. They should only be less tall on phones (V2).
- **Three "Start something new" cards in the account.** They are the three real starting points.
- **Numbered steps on About.** The order matters, so the numbers mean something.
- **Icons in the plan.** They repeat the category icons used elsewhere, so they help recognition.
