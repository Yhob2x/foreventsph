import { useEffect, useState } from 'react'
import { tabClass } from '@/components/profile/tab-class'
import { scrollBehavior } from '@/lib/motion/reduced-motion'

export type ProfileSection = { id: string; label: string }

/** Where a section counts as reached: under the site header (64 px) and this bar. */
const READING_LINE = 160

/**
 * Sticky menu of the public profile: all sections are on one page, so nothing is hidden behind a tab.
 * Real links (#services), so a section can be shared; the current one follows the scroll position.
 */
export function SectionNav({ sections }: { sections: ProfileSection[] }) {
  const [current, setCurrent] = useState(sections[0]?.id)
  const ids = sections.map((section) => section.id).join(' ')
  useEffect(() => {
    const update = () => {
      const list = ids.split(' ')
      const root = document.documentElement
      // The last section may be too short to reach the line, so the end of the page selects it.
      const atEnd = root.scrollHeight > root.clientHeight && window.scrollY + window.innerHeight >= root.scrollHeight - 4
      const reached = list.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= READING_LINE)
      setCurrent((atEnd ? list.at(-1) : reached.at(-1)) ?? list[0])
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [ids])

  return (
    <nav aria-label="Profile sections" className="sticky top-16 z-20 -mx-4 flex gap-6 overflow-x-auto border-b border-border bg-white px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          aria-current={current === section.id ? 'true' : undefined}
          className={tabClass(current === section.id)}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            // Keep Inertia's history state; only the address changes.
            window.history.replaceState(window.history.state, '', `#${section.id}`)
            document.getElementById(section.id)?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
          }}
        >
          {section.label}
        </a>
      ))}
    </nav>
  )
}
