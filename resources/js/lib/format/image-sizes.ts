/** `sizes` for responsive images (UI_UX_GUIDELINES §19), matched to each layout's columns. */
export const IMAGE_SIZES = {
  // Home feed grid: 2 → 3 → 4 → 5 columns.
  grid: '(min-width:1536px) 20vw, (min-width:1280px) 25vw, (min-width:1024px) 33vw, 50vw',
  // Profile Work grid beside the 320 px info column: 1 → 2 → 3 columns (owner's masonry: up to 4).
  profile: '(min-width:1280px) 25vw, (min-width:640px) 50vw, 100vw',
  // Open album, a window up to 1024 px wide: 2 → 3 → 4 columns (two photos: 2).
  album: '(min-width:1024px) 256px, (min-width:768px) 33vw, 50vw',
  // Supplier card strip: four tiles across one card.
  strip: '(min-width:1024px) 8vw, 25vw',
  // More Like This: 96–112 px tall thumbnails.
  thumb: '200px',
  // Photo viewer: nearly the full width, capped by its max-w-6xl.
  viewer: '(min-width:1152px) 1152px, 100vw',
} as const
