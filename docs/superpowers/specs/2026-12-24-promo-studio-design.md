# WP-2.15 Promo Studio: free and premium templates

Status: built on the owner's request of 2026-12-23. The request says "extend the Supplier Promo Studio", but no studio existed; only social share cards (WP-2.14). This work package therefore includes the studio itself.

## Goal
Suppliers turn their real services, packages and public photos into square, portrait and landscape promo pictures. Free designs are complete and useful. Premium designs add more advanced layouts and need a plan with `promo.premium_templates`.

## Approaches considered
1. **Drawn on the server with GD (chosen).** Extends the share card drawing code. The full-size picture exists only after the plan check, so premium designs cannot be taken from the browser.
2. Drawn in the browser on a canvas: quicker previews, but every premium asset and layout reaches people without access.
3. A headless browser on the server: richer type, but a heavy new service before hosting is chosen (OD-09).

## Rules
- A template is a drawn layout (`PromoComposition`) plus its own colours, display font, starting text, categories, shapes and season. Admins create templates by choosing a layout and setting the rest; a new layout is code.
- Business name, logo, category, place, contacts and address come from the profile. Photos come only from the supplier's public work. Texts start from a real service or package where the template promotes one.
- Without premium access: previews only, 720 px wide with a watermark. Saving, changing and exporting answer `403 PREMIUM_REQUIRED`.
- Access follows the Phase 4 subscription: it lasts until the paid period ends (also when cancelled) or until the grace period after a missed renewal ends, then the Free plan applies.
- When access ends, saved premium designs stay. They can be seen (watermarked) and deleted, and work again when access returns.
- A template that is unpublished, out of season or changed to another tier leaves the library; designs already made with it keep working under its current tier.
- Uploaded artwork stays on the private disk and is served to admins only.
- Use is recorded per business: view, select, upgrade, create, export. No personal data, no estimates.

## Not built, and why
- **Testimonial template:** genuine reviews do not exist before Phase 5 (BR-260).
- **Payments and plans** belong to Phase 4 (WP-4.1, WP-4.2), which landed while this was built. This work only adds the plan feature `promo.premium_templates` (on for Pro and Premium, owner decision 2026-12-23), a link to the plan page, and a notice that leads back to the wanted template.
