import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from '@inertiajs/react'
import { ClockIcon, SearchIcon, StoreFrontIcon, TagsIcon, TrendUpIcon, type DafynIcon } from 'dafyn'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { getSuggestions } from '@/lib/public/search'
import { clearRecentSearches, recentSearches } from '@/lib/public/search-session'
import { cn } from '@/lib/utils'

type Option = { key: string; label: string; detail?: string; icon: DafynIcon; pick: () => void }
type Group = { label: string; options: Option[] }

/**
 * Search field with suggestions (WP-9.8): recent and popular searches while empty; words, categories and suppliers while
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
  const [recent, setRecent] = useState<string[]>([])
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
  // Popular searches answer an empty box only; right after the first letters they are still the last answer.
  const data = suggestions.data
  const popular = (data?.popular ?? []).filter((term) => !recent.includes(term))
  const groups: Group[] = (typed
    ? [
        { label: 'Searches', options: (data?.terms ?? []).map((term) => searchFor(term, SearchIcon, 'term')) },
        { label: 'Categories', options: (data?.categories ?? []).map((c) => ({ key: `category:${c.slug}`, label: c.name, icon: TagsIcon, pick: () => router.visit(categoryHref(c.slug)) })) },
        { label: 'Suppliers', options: (data?.suppliers ?? []).map((s) => ({ key: `supplier:${s.slug}`, label: s.name, detail: s.category ?? undefined, icon: StoreFrontIcon, pick: () => router.visit(`/suppliers/${s.slug}`) })) },
      ]
    : [
        { label: 'Recent searches', options: recent.map((term) => searchFor(term, ClockIcon, 'recent')) },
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
          className={cn('absolute inset-x-0 top-full z-40 mt-2 max-h-[min(26rem,60dvh)] overflow-y-auto rounded-xl border border-border bg-white p-2 text-left shadow-lg', panelClass)}
        >
          <div id={listId} role="listbox" aria-label="Search suggestions">
            {groups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label}>
                <p aria-hidden="true" className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">{group.label}</p>
                {group.options.map((option) => {
                  index += 1
                  const at = index
                  const Icon = option.icon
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
                      <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {option.detail && <span className="max-w-[45%] truncate text-muted-foreground">{option.detail}</span>}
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
      )}
      <span aria-live="polite" className="sr-only">{visible ? `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}. Use the arrow keys to choose.` : ''}</span>
    </div>
  )
}
