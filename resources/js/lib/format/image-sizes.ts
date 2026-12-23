/** `sizes` for responsive images (UI_UX_GUIDELINES §19), matched to each layout's columns. */
export const IMAGE_SIZES = {
  // Home feed grid: 2 → 3 → 4 → 5 columns.
  grid: '(min-width:1536px) 20vw, (min-width:1280px) 25vw, (min-width:1024px) 33vw, 50vw',
  // Profile Work masonry beside the 320 px info column: 1 → 2 → 3 → 4 columns.
  profile: '(min-width:1536px) 25vw, (min-width:1024px) 30vw, (min-width:640px) 50vw, 100vw',
  // Public profile gallery: rows of mixed widths, so browsers that can use the drawn size of a lazy image; others use the estimate.
  work: 'auto, (min-width:1024px) 40vw, (min-width:640px) 50vw, 100vw',
  // Supplier card strip: four tiles across one card.
  strip: '(min-width:1024px) 8vw, 25vw',
  // More Like This: 96–112 px tall thumbnails.
  thumb: '200px',
  // Photo viewer: nearly the full width, capped by its max-w-6xl.
  viewer: '(min-width:1152px) 1152px, 100vw',
} as const
