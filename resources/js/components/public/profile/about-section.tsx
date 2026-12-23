import { BadgeCheckIcon, CalendarHeartIcon, ClockIcon, NavigationArrowIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { yearsInBusiness } from '@/lib/format/years'
import type { PublicSupplier } from '@/lib/public/discovery'

/** Only what the profile really holds (never invented); no entry when the supplier gave nothing. */
function reasons(supplier: PublicSupplier): { icon: ReactNode; title: string; text: string }[] {
  const years = yearsInBusiness(supplier.years_in_business)
  return [
    supplier.verification_status === 'verified' && { icon: <BadgeCheckIcon />, title: 'Checked by foreventsPh', text: 'We reviewed proof that this business actively provides event services. This is not a guarantee of service quality.' },
    years && { icon: <ClockIcon />, title: years, text: 'As stated by the supplier.' },
    supplier.event_types.length > 0 && { icon: <CalendarHeartIcon />, title: 'Events they work on', text: supplier.event_types.map((event) => event.name).join(', ') },
    supplier.service_areas.length > 0 && { icon: <NavigationArrowIcon />, title: 'Where they work', text: supplier.service_areas.map((area) => area.name).join(', ') },
  ].filter((reason) => !!reason)
}

export function AboutSection({ supplier }: { supplier: PublicSupplier }) {
  const list = reasons(supplier)
  return (
    <div className="grid gap-10">
      <p className="max-w-prose text-base whitespace-pre-line sm:text-lg">{supplier.description || 'More information about this supplier will be added soon.'}</p>
      {list.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold">Why choose {supplier.name}</h3>
          <ul className="mt-4 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {list.map((reason) => (
              <li key={reason.title} className="flex gap-3">
                <span aria-hidden="true" className="mt-0.5 text-brand-strong [&_svg]:size-5">{reason.icon}</span>
                <div className="min-w-0">
                  <p className="font-semibold">{reason.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{reason.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {supplier.attributes.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold">Details</h3>
          <p className="text-sm text-muted-foreground">As stated by the supplier. The Verified badge does not cover these.</p>
          {supplier.attributes.map((group) => (
            <div key={group.category.slug} className="mt-4">
              {supplier.attributes.length > 1 && <h4 className="text-sm font-semibold">{group.category.name}</h4>}
              <dl className="mt-1 grid gap-x-10 text-sm sm:grid-cols-2">
                {group.items.map((item) => (
                  <div key={item.key} className="flex flex-wrap justify-between gap-x-4 border-b border-border py-2">
                    <dt className="text-muted-foreground">{item.label}:</dt>
                    <dd className="font-medium">{item.values.join(', ')}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
