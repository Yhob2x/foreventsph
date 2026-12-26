import { humanize } from '@/lib/admin/format'
import { publicationReviewUrl, type SharedContact } from '@/lib/admin/review-api'

/** Other businesses with the same Facebook Page or phone, or a similar name (BR-031): a warning, never a block. A new tab keeps a typed reason. */
export function SharedContacts({ items }: { items: SharedContact[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
      <p className="font-semibold">Possible duplicate: other businesses use the same details or a similar name</p>
      <ul className="mt-1 grid gap-1">
        {items.map((item) => (
          <li key={item.id} className="break-words">
            <a href={publicationReviewUrl(item.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium underline sm:min-h-6">{item.name}</a>
            {' '}({humanize(item.status).toLowerCase()}): same {item.same.map((what) => what === 'name' ? 'or similar name' : what).join(' and ')}{item.same_owner && !item.same.includes('owner') && ', same owner'}
          </li>
        ))}
      </ul>
    </div>
  )
}
