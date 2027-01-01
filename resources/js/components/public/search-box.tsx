import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import { ClockIcon, MapPinIcon, SearchIcon, TagsIcon, TrendUpIcon, type DafynIcon } from 'dafyn'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { getSuggestions, type SearchSuggestions } from '@/lib/public/search'
import { clearRecentSearches, recentSearches, rememberSupplier, type RecentSearch } from '@/lib/public/search-session'
import { cn } from '@/lib/utils'

type Supplier = SearchSuggestions['suppliers'][number]
/** A supplier shows its picture, business type and place instead of an icon. */
type Option = { key: string; label: string; pick: () => void } & ({ icon: DafynIcon } | { supplier: Supplier })
type Group = { label: string; options: Option[] }

/**
 * Search field with suggestions (WP-9.8): recent searches and suppliers, and popular searches, while empty; words, categories and suppliers while
 * typing. Follows the ARIA combobox pattern: arrow keys choose, Enter opens, Escape closes. It stands inside a form, so
 * Enter without a choice submits that form as before, also when the suggestions never arrive.
 */
export function SearchBox({ id, label, placeholder, defaultValue = '', className, panelClass, onSearch, categoryHref = (slug) => `/categories/${slug}` }: {
  id: string
  label: string
  placeholder: string
  defaultValue?: string
  className?: string
  /** Where the panel stands, relative to the nearest positioned parent. */
  panelClass?: string
  /** A suggested, recent or popular search was chosen. */
  onSearch: (text: string) => void
  categoryHref?: (slug: string) => string
}) {
  const [text, setText] = useState(defaultValue)
  const [asked, setAsked] = useState(defaultValue.trim())
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [recent, setRecent] = useState<RecentSearch[]>([])
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  // One request per pause, not one per letter.
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text.trim()), 200)
    return () => clearTimeout(timer)
  }, [text])
  const typed = text.trim().length >= 2
  const query = asked.length >= 2 ? asked : ''
  const suggestions = useQuery({
    queryKey: ['search-suggestions', query.toLowerCase()],
    queryFn: ({ signal }) => getSuggestions(query, signal),
    enabled: open,
    staleTime: 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  })

  const show = () => {
    if (open) return
    setRecent(recentSearches())
    setActive(-1)
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    setActive(-1)
  }
  const searchFor = (term: string, icon: DafynIcon, group: string): Option => ({ key: `${group}:${term}`, label: term, icon, pick: () => { setText(term); onSearch(term) } })
  const openSupplier = (supplier: Supplier): Option => ({ key: `supplier:${supplier.slug}`, label: supplier.name, supplier, pick: () => { rememberSupplier(supplier); router.visit(`/suppliers/${supplier.slug}`) } })
  // Popular searches answer an empty box only; right after the first letters they are still the last answer.
  const data = suggestions.data
  const popular = (data?.popular ?? []).filter((term) => !recent.includes(term))
  const groups: Group[] = (typed
    ? [
        { label: 'Searches', options: (data?.terms ?? []).map((term) => searchFor(term, SearchIcon, 'term')) },
        { label: 'Categories', options: (data?.categories ?? []).map((c) => ({ key: `category:${c.slug}`, label: c.name, icon: TagsIcon, pick: () => router.visit(categoryHref(c.slug)) })) },
        { label: 'Suppliers', options: (data?.suppliers ?? []).map(openSupplier) },
      ]
    : [
        { label: 'Recent searches', options: recent.map((item) => (typeof item === 'string' ? searchFor(item, ClockIcon, 'recent') : openSupplier(item))) },
        { label: 'Popular searches', options: popular.map((term) => searchFor(term, TrendUpIcon, 'popular')) },
      ]
  ).filter((group) => group.options.length > 0)
  const options = groups.flatMap((group) => group.options)
  const visible = open && options.length > 0
  const chosen = visible ? options[active] : undefined
  const optionId = (index: number) => `${listId}-${index}`

  const pick = (option: Option) => {
    close()
    option.pick()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!visible) return show()
      const step = event.key === 'ArrowDown' ? 1 : -1
      // -1 is the text itself, between the last option and the first.
      setActive((at) => (at + 1 + step + options.length + 1) % (options.length + 1) - 1)
    } else if (event.key === 'Enter') {
      if (chosen) {
        event.preventDefault()
        pick(chosen)
      } else close()
    } else if (event.key === 'Escape' && visible) {
      event.preventDefault() // a search field would also empty itself
      close()
    }
  }

  let index = -1
  return (
    <div className="contents" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) close() }}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <input
        ref={input}
        id={id}
        name="q"
        type="search"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={chosen ? optionId(active) : undefined}
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
        value={text}
        placeholder={placeholder}
        onChange={(event) => { setText(event.target.value); setActive(-1); show() }}
        onFocus={show}
        onClick={show}
        onKeyDown={onKeyDown}
        className={className}
      />
      {visible && (
        <div
          // Keeps the focus in the field, so the phone's keyboard stays where it is.
          onMouseDown={(event) => event.preventDefault()}
          className={cn('absolute inset-x-0 top-full z-40 mt-2 flex max-h-[min(30rem,60dvh)] flex-col overflow-hidden rounded-xl border border-border bg-white text-left shadow-lg', panelClass)}
        >
          <div className="min-h-0 overflow-y-auto p-2">
            <div id={listId} role="listbox" aria-label="Search suggestions">
              {groups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label}>
                  <p aria-hidden="true" className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">{group.label}</p>
                  {group.options.map((option) => {
                    index += 1
                    const at = index
                    return (
                      <div
                        key={option.key}
                        id={optionId(at)}
                        role="option"
                        aria-selected={at === active}
                        ref={at === active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                        onClick={() => pick(option)}
                        className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm hover:bg-muted', at === active && 'bg-muted')}
                      >
                        {'supplier' in option ? <SupplierRow supplier={option.supplier} /> : (
                          <>
                            <option.icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">{option.label}</span>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {!typed && recent.length > 0 && (
              <button type="button" onClick={() => { clearRecentSearches(); setRecent([]); input.current?.focus() }} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-strong hover:bg-muted">
                Clear recent searches
              </button>
            )}
          </div>
          {/* Screen readers hear the same in the live text below. */}
          <p aria-hidden="true" className="hidden shrink-0 gap-4 border-t border-border bg-muted px-4 py-2 text-xs text-muted-foreground md:flex">
            <span><Key>↑</Key> <Key>↓</Key> choose</span>
            <span><Key>↵</Key> open</span>
            <span><Key>esc</Key> close</span>
          </p>
        </div>
      )}
      <span aria-live="polite" className="sr-only">{visible ? `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}. Use the arrow keys to choose.` : ''}</span>
    </div>
  )
}

function SupplierRow({ supplier }: { supplier: Supplier }) {
  return (
    <>
      <span aria-hidden="true" className="my-2 flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-foreground font-bold text-white">
        {supplier.logo_url ? <img src={supplier.logo_url} alt="" decoding="async" className="size-full object-cover" /> : supplier.name.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{supplier.name}</span>
        {/* On phones the place stands here: beside the name it would be cut off. */}
        <span className="block truncate text-xs text-muted-foreground">
          {supplier.category}
          {supplier.location && <span className="sm:hidden">{supplier.category && ' · '}{supplier.location}</span>}
        </span>
      </span>
      {supplier.location && (
        <span className="hidden max-w-[40%] items-center gap-1 text-xs text-muted-foreground sm:flex">
          <MapPinIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{supplier.location}</span>
        </span>
      )}
    </>
  )
}

function Key({ children }: { children: string }) {
  return <kbd className="inline-block min-w-5 rounded border border-border bg-white px-1 text-center font-sans">{children}</kbd>
}
