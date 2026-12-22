import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LogOutIcon, MenuIcon, SearchIcon } from 'dafyn'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, router } from '@inertiajs/react'
import { BrandWordmark } from '@/components/layout/brand-wordmark'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness } from '@/hooks/use-business'
import { useMe } from '@/hooks/use-me'
import { logout, meQueryKey } from '@/lib/auth/api'

const MENU = [
  { to: '/services', label: 'Services and packages' },
  { to: '/inquiries', label: 'Inquiries' },
  { to: '/verification', label: 'Verification' },
  { to: '/dashboard', label: 'Dashboard' },
]

const menuItem = 'flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-sm hover:bg-muted'
// No display class here: callers add `inline-flex` or `hidden sm:inline-flex`, else `hidden` is overridden.
const navLink = 'min-h-11 items-center px-2 text-base font-bold hover:text-brand-strong'
const pill = 'h-11 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-semibold whitespace-nowrap text-primary-foreground hover:bg-brand-hover sm:px-5'

/**
 * Disclosure menu for the header (WP-2.3a): a button that opens a panel of links. Escape closes it
 * and returns focus to the button; a click outside or on an item closes it too.
 */
const avatarButton = 'flex size-11 items-center justify-center overflow-hidden rounded-full bg-brand-subtle text-sm font-bold text-brand-strong'

function HeaderMenu({ label, trigger, className = '', buttonClass = avatarButton, panelClass = 'w-64', children }: {
  label: string
  trigger: ReactNode
  className?: string
  buttonClass?: string
  panelClass?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return (
    <div
      ref={root}
      className={`relative ${className}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className={buttonClass}
      >
        {trigger}
      </button>
      {open && (
        <div id={id} onClick={() => setOpen(false)} className={`absolute right-0 z-40 mt-2 rounded-lg border border-border bg-white p-2 shadow-md ${panelClass}`}>
          {children}
        </div>
      )}
    </div>
  )
}

function useSignOut(to: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => logout(),
    onSettled: () => {
      queryClient.setQueryData(meQueryKey, null)
      router.visit(to, { replace: true })
    },
  })
}

function SignOutItem({ to }: { to: string }) {
  const signOut = useSignOut(to)
  return (
    <button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate()} className={menuItem}>
      <LogOutIcon aria-hidden="true" className="size-4" />
      {signOut.isPending ? 'Signing out…' : 'Sign out'}
    </button>
  )
}

function HeaderSearch() {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    router.visit(q ? `/?q=${encodeURIComponent(q)}` : '/')
  }
  return (
    <form role="search" onSubmit={submit} className="hidden flex-1 md:block md:max-w-xl">
      <label htmlFor="header-search" className="sr-only">Search foreventsPh</label>
      <div className="relative">
        <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id="header-search"
          name="q"
          maxLength={100}
          type="search"
          placeholder="Search photographers, caterers, venues…"
          className="h-11 w-full rounded-full border border-transparent bg-muted pr-4 pl-11 text-sm placeholder:text-muted-foreground focus:border-ring focus:bg-white"
        />
      </div>
    </form>
  )
}

/** Signed-in supplier: "Share work" pill and avatar menu (business name, sections, sign out). */
function SupplierAccount() {
  const { active } = useActiveBusiness()
  const business = useBusiness(active?.id)
  const name = active?.name ?? 'My profile'
  const logo = business.data?.logo?.url
  // Slug URLs directly; the /supplier/portfolio and /supplier/profile redirects are only for old links.
  const photos = active ? `/supplier/${active.slug}/photos` : '/supplier/portfolio'

  return (
    <>
      <Link href={photos} className={`hidden sm:inline-flex ${pill}`}>Share work</Link>
      <HeaderMenu label="Account menu" trigger={logo ? <img src={logo} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}>
        <Link href={active ? `/supplier/${active.slug}` : '/supplier/profile'} className="block rounded-md px-3 py-2 hover:bg-muted">
          <span className="block truncate font-semibold">{name}</span>
          <span className="text-sm text-muted-foreground">View your profile</span>
        </Link>
        <hr className="my-2 border-border" />
        {active && MENU.map((item) => (
          <Link key={item.to} href={`/supplier/${active.slug}${item.to}`} className={menuItem}>{item.label}</Link>
        ))}
        <Link href={photos} className={menuItem}>Manage photos</Link>
        <hr className="my-2 border-border" />
        <Link href="/account/saved" className={menuItem}>Saved</Link>
        <Link href="/account/inquiries" className={menuItem}>My inquiries</Link>
        <Link href="/account" className={menuItem}>Account settings</Link>
        <Link href="/about" className={`${menuItem} sm:hidden`}>About foreventsPh</Link>
        <SignOutItem to="/supplier/login" />
      </HeaderMenu>
    </>
  )
}

/** Signed-in customer: avatar menu with account settings and sign out (WP-2.1). */
function CustomerAccount({ name }: { name: string }) {
  return (
    <HeaderMenu label="Account menu" trigger={name.charAt(0).toUpperCase()}>
      <p className="truncate px-3 py-2 font-semibold">{name}</p>
      <hr className="my-2 border-border" />
      <Link href="/account/saved" className={menuItem}>Saved</Link>
      <Link href="/account/inquiries" className={menuItem}>Inquiries</Link>
      <Link href="/account/event-requests" className={menuItem}>Event requests</Link>
      <Link href="/account" className={menuItem}>Account settings</Link>
      <Link href="/about" className={`${menuItem} sm:hidden`}>About foreventsPh</Link>
      <SignOutItem to="/" />
    </HeaderMenu>
  )
}

/** Signed-in admin on public pages: Admin and Sign out (WP-2.3a). */
function AdminAccount({ name }: { name: string }) {
  return (
    <>
      <Link href="/admin" className={`inline-flex ${pill}`}>Admin</Link>
      <HeaderMenu label="Account menu" trigger={name.charAt(0).toUpperCase()}>
        <p className="truncate px-3 py-2 font-semibold">{name}</p>
        <hr className="my-2 border-border" />
        <Link href="/admin" className={menuItem}>Admin</Link>
        <Link href="/about" className={`${menuItem} sm:hidden`}>About foreventsPh</Link>
        <SignOutItem to="/admin/login" />
      </HeaderMenu>
    </>
  )
}

/**
 * One Behance-style top bar for the whole site (ADR-0005): wordmark, Explore, About, search, and
 * on the right either the guest links or the signed-in account.
 */
export function SiteHeader() {
  const { data: me } = useMe()
  const isSupplier = !!me?.roles.includes('supplier')
  const isAdmin = !!me && (me.roles.includes('admin') || me.roles.includes('super_admin'))
  const queryClient = useQueryClient()
  // Links to Home start over, as Behance's Explore does: back to the top and a fresh first page
  // of work, even when the visitor is already on / (where the link alone would do nothing).
  const startOver = () => {
    window.scrollTo(0, 0)
    void queryClient.resetQueries({ queryKey: ['public-feed'] })
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
        <Link href="/" onClick={startOver} aria-label="foreventsPh home" className="shrink-0 rounded-md"><BrandWordmark className="text-xl font-bold" /></Link>
        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-4">
          {/* Explore is Home since WP-2.2b; phones use the search icon, which keeps the bar inside 360 px. */}
          <Link href="/" onClick={startOver} className={`hidden sm:inline-flex ${navLink}`}>Explore</Link>
          <Link href="/about" className={`hidden sm:inline-flex ${navLink}`}>About</Link>
        </nav>
        <HeaderSearch />
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Phones: the search pill is hidden, so offer a search icon (UI_UX_GUIDELINES §8). */}
          <Link href="/" onClick={startOver} aria-label="Search" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted md:hidden">
            <SearchIcon aria-hidden="true" className="size-5" />
          </Link>
          {isSupplier ? (
            <SupplierAccount />
          ) : isAdmin ? (
            <AdminAccount name={me.name} />
          ) : me ? (
            <CustomerAccount name={me.name} />
          ) : (
            <>
              <Link href="/sign-in" className="hidden min-h-11 items-center px-3 text-sm font-semibold hover:text-brand-strong sm:inline-flex">Sign in</Link>
              <Link href="/supplier/register" className={`inline-flex ${pill}`}>For suppliers</Link>
              <HeaderMenu label="Menu" className="sm:hidden" buttonClass="flex size-11 items-center justify-center rounded-full hover:bg-muted" panelClass="w-56" trigger={<MenuIcon aria-hidden="true" className="size-5" />}>
                <Link href="/sign-in" className={menuItem}>Sign in</Link>
                <Link href="/about" className={menuItem}>About foreventsPh</Link>
                <Link href="/contact" className={menuItem}>Contact</Link>
              </HeaderMenu>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
