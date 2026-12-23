/**
 * True when the visitor asked for less motion. The global CSS rule (resources/css/app.css) does not reach
 * scripts, so smooth scrolling and gesture motion check this (MOTION_DESIGN_GUIDELINES §5).
 */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** `smooth`, or `auto` under reduced motion. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}
