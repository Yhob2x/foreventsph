import type { PortfolioItem } from '@/lib/supplier/portfolio-api'

/** The same number as ProfileCompleteness::MIN_PHOTOS. */
export const MIN_PHOTOS = 3

/** Photos that count for going live once the server has prepared them. */
export const stepPhotos = (items: PortfolioItem[]) =>
  items.filter((item) => item.type === 'image' && item.visibility === 'visible' && item.moderation_status === 'approved' && item.processing_status !== 'failed')
