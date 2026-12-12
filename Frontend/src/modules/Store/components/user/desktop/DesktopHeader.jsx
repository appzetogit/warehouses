import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ChevronDown, ChevronRight, Heart, MapPin, Search, ShoppingBag, User, X, Zap } from "lucide-react"
import { useDeliveryLocation } from "@store/context/DeliveryLocationContext"
import { useCart } from "@store/context/CartContext"
import { useStoreMode } from "@store/context/StoreModeContext"
import { useProfile } from "@store/context/ProfileContext"
import { clearHomeScrollState } from "@store/utils/homeScrollRestore"
import { useLocationSelector } from "../UserLayout"
import RotatingSearchHint from "../mobile/RotatingSearchHint"
import { useBusinessSettings, usePublicCategories } from "./useDesktopShell"
import { locationPincode } from "./useDeliveryEstimates"
import { useQuickCartPanel } from "./quick/QuickCartPanel"
import SearchSuggestions, { useSearchSuggestions, useSuggestionKeyboard } from "./SearchSuggestions"

/**
 * Desktop (lg+) storefront header, laid out like Myntra: one white bar with
 * the logo, uppercase categories with hover panels, a flat search box, the
 * Shop/Quick switch and icon actions over small labels.
 */

// The light-background logo (the footer uses it too); the business logo is
// uploaded for dark backgrounds, so it is not used on the cream band.
const BRAND_LOGO_ON_LIGHT = "/brand/logo-on-light.png"

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-brown"

// A header action (location, profile, wishlist, bag): icon over a small label.
const actionItem = `flex min-w-[58px] flex-col items-center justify-center gap-1 px-2 text-app-ink transition-colors hover:text-app-brown ${focusRing}`

const isSignedIn = () => {
  try {
    return localStorage.getItem("user_authenticated") === "true" || !!localStorage.getItem("user_accessToken")
  } catch {
    return false
  }
}

const countLabel = (n) => (n > 99 ? "99+" : String(n))

function AccountMenu({ firstName, signedIn, storePath }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const closeTimer = useRef(null)
  const show = () => {
    clearTimeout(closeTimer.current)
    setOpen(true)
  }
  const hide = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 120)
  }
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  const items = signedIn
    ? [
        ["Your Profile", "/profile"],
        ["Your Orders", "/orders"],
        ["Coins", "/coins"],
        ["Wallet", "/wallet"],
        ["Wishlist", "/profile/favorites"],
        ["Sign Out", "/profile/logout"],
      ]
    : [["Sign in", "/auth/login"]]

  const menuItem = "block rounded-lg px-3 py-2 text-[13px] text-app-ink transition-colors hover:bg-app-tint hover:text-app-brown"

  return (
    <div
      ref={ref}
      className="relative h-full"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(e) => {
        if (!ref.current?.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false)
      }}
    >
      <Link
        to={signedIn ? "/profile" : "/auth/login"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={signedIn ? "Your account" : "Sign in"}
        className={`${actionItem} h-full`}
      >
        <User className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden="true" />
        <span className="text-[11.5px] font-bold leading-none">{signedIn ? firstName || "Profile" : "Sign in"}</span>
      </Link>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 w-60 rounded-b-2xl border border-app-line bg-white p-2 text-app-ink shadow-[0_12px_32px_rgba(25,20,17,0.14)]"
        >
          <p className="px-3 pb-2 pt-1 text-[12px] text-app-muted">
            {signedIn ? `Hello, ${firstName || "there"}` : "Sign in to see orders, coins and your wallet."}
          </p>
          {items.map(([label, to]) => (
            <Link key={to} role="menuitem" to={to} onClick={() => setOpen(false)} className={menuItem}>
              {label}
            </Link>
          ))}
          <div className="my-1 border-t border-app-line" />
          <Link role="menuitem" to={storePath("/cart")} onClick={() => setOpen(false)} className={menuItem}>
            Your Bag
          </Link>
        </div>
      ) : null}
    </div>
  )
}

export function CategoryDrawer({ open, onClose, tree, storePath, brandName }) {
  const panelRef = useRef(null)
  const [expanded, setExpanded] = useState(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!open) return undefined
    const prev = document.activeElement
    panelRef.current?.querySelector("button, a")?.focus()
    const onKey = (e) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open, onClose])

  // Stay mounted for the closing slide, and start off-canvas on the opening one.
  useEffect(() => {
    if (!open) {
      setShown(false)
      return undefined
    }
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [open])

  if (!open) return null

  const row = "hover:bg-app-tint hover:text-app-brown transition-colors"

  return (
    <div className="fixed inset-0 z-[60] font-app" role="dialog" aria-modal="true" aria-label="All categories">
      <button
        type="button"
        aria-label="Close categories"
        onClick={onClose}
        className={`absolute inset-0 h-full w-full cursor-default bg-black/50 transition-opacity duration-300 ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        ref={panelRef}
        className={`absolute left-0 top-0 flex h-full w-[86%] max-w-[365px] flex-col bg-white text-app-ink shadow-2xl transition-transform duration-300 ease-out ${
          shown ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* The band carries the header's cream, so the drawer reads as part of it. */}
        <div className="flex h-[60px] items-center justify-between gap-2 border-b border-app-line bg-[linear-gradient(180deg,#F1E4D6_0%,#F8F1EA_100%)] px-5">
          <span className="truncate text-[16px] font-bold">Hello, shop {brandName}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`shrink-0 rounded-full p-1.5 hover:bg-black/[0.06] ${focusRing}`}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          <h2 className="px-5 pb-1 pt-3 font-app-display text-[24px] font-bold text-app-brown">Shop by Category</h2>
          <ul>
            {tree.map((c) => (
              <li key={c.id}>
                <div className="flex items-center">
                  <Link
                    to={storePath(`/category/${c.slug}`)}
                    onClick={onClose}
                    className={`min-w-0 flex-1 truncate px-5 py-3 text-[14px] ${row}`}
                  >
                    {c.name}
                  </Link>
                  {c.children.length ? (
                    <button
                      type="button"
                      aria-expanded={expanded === c.id}
                      aria-label={`Show ${c.name} subcategories`}
                      onClick={() => setExpanded((v) => (v === c.id ? null : c.id))}
                      className={`px-4 py-3 text-app-muted ${row}`}
                    >
                      <ChevronRight className={`h-4 w-4 transition-transform ${expanded === c.id ? "rotate-90" : ""}`} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {expanded === c.id ? (
                  <ul className="bg-app-alt">
                    {c.children.map((s) => (
                      <li key={s.id}>
                        <Link
                          to={storePath(`/category/${s.slug}`)}
                          onClick={onClose}
                          className={`block truncate px-9 py-2 text-[13px] ${row}`}
                        >
                          {s.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
            {!tree.length ? <li className="px-5 py-3 text-app-muted">No categories yet.</li> : null}
          </ul>
          <div className="mt-2 border-t border-app-line pt-2">
            <Link to={storePath("/categories")} onClick={onClose} className={`block px-5 py-3 text-[14px] ${row}`}>
              See All Categories
            </Link>
            <Link to="/help" onClick={onClose} className={`block px-5 py-3 text-[14px] ${row}`}>
              Help
            </Link>
          </div>
        </nav>
      </div>
    </div>
  )
}

/** A header action in Myntra's style: the icon over a small bold label, with an optional count badge. */
function IconLink({ to, label, icon: Icon, badge = 0, caption, onClick, asButton = false, ...rest }) {
  const body = (
    <>
      <span className="relative flex h-6 items-center justify-center">
        <Icon className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden="true" />
        {badge > 0 ? (
          <span
            key={badge}
            className="wh-pop absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#E8772E] px-1 text-[10px] font-bold leading-none text-white"
          >
            {countLabel(badge)}
          </span>
        ) : null}
      </span>
      {caption ? <span className="text-[11.5px] font-bold leading-none">{caption}</span> : null}
    </>
  )
  const className = `${actionItem} relative`
  return asButton ? (
    <button type="button" onClick={onClick} aria-label={label} className={className} {...rest}>
      {body}
    </button>
  ) : (
    <Link to={to} aria-label={label} className={className} {...rest}>
      {body}
    </Link>
  )
}

const menuRow = "block rounded-lg px-3 py-2 text-[13.5px] text-app-ink transition-colors hover:bg-app-tint hover:text-app-brown"

// Bold uppercase category links with an orange bar that grows in on hover.
const navLink = `relative flex h-full items-center whitespace-nowrap px-3.5 text-[13px] font-bold uppercase tracking-[0.06em] text-app-ink transition-colors hover:text-app-brown after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:origin-left after:scale-x-0 after:rounded-full after:bg-[#E8772E] after:transition-transform after:duration-200 hover:after:scale-x-100 ${focusRing}`

/**
 * How many main categories sit in the bar at this window width; the rest go
 * under More. Fewer on narrower screens so the search box never gets crushed.
 */
const navCountFor = (width) => (width >= 1600 ? 6 : width >= 1440 ? 5 : width >= 1360 ? 4 : width >= 1200 ? 3 : 2)

function useNavCount() {
  const [count, setCount] = useState(() => (typeof window === "undefined" ? 6 : navCountFor(window.innerWidth)))
  useEffect(() => {
    const update = () => setCount(navCountFor(window.innerWidth))
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])
  return count
}

/**
 * One main category in the nav. Hovering (or focusing) one with subcategories
 * opens a wide panel under the header listing them, as on Myntra.
 */
function NavCategory({ cat, to, current, open, onOpen, onClose, storePath }) {
  const hasPanel = cat.children?.length > 0
  return (
    <li className="flex h-full" onMouseEnter={() => onOpen(hasPanel ? cat.id : null)} onMouseLeave={onClose}>
      <Link
        to={to}
        aria-current={current ? "page" : undefined}
        aria-haspopup={hasPanel ? "true" : undefined}
        aria-expanded={hasPanel ? open : undefined}
        onFocus={() => onOpen(hasPanel ? cat.id : null)}
        className={`${navLink} ${current || open ? "text-app-brown after:scale-x-100" : ""}`}
      >
        {cat.name}
      </Link>
      {hasPanel && open ? (
        <div
          role="region"
          aria-label={`${cat.name} categories`}
          className="absolute inset-x-0 top-full z-50 border-t border-app-line bg-white shadow-[0_18px_40px_rgba(25,20,17,0.12)]"
        >
          <div className="mx-auto flex max-w-[1400px] gap-10 px-10 py-7">
            <div className="min-w-[220px]">
              <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.08em] text-[#E8772E]">{cat.name}</p>
              <ul className="grid grid-flow-col grid-rows-[repeat(8,auto)] gap-x-12 gap-y-2.5">
                {cat.children.map((s) => (
                  <li key={s.id}>
                    <Link
                      to={storePath(`/category/${s.slug}`)}
                      onClick={onClose}
                      className={`text-[14px] text-app-ink/80 transition-colors hover:font-semibold hover:text-app-ink ${focusRing}`}
                    >
                      {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                to={to}
                onClick={onClose}
                className={`mt-5 inline-flex items-center gap-1 text-[13px] font-bold text-app-brown hover:underline ${focusRing}`}
              >
                View all {cat.name} <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {cat.image ? (
              <Link to={to} onClick={onClose} tabIndex={-1} className="ml-auto block w-[200px] shrink-0 overflow-hidden rounded-2xl">
                <img src={cat.image} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-300 hover:scale-105" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  )
}

/** "More": the main categories that do not fit, plus All categories, selling and help. */
function MoreMenu({ cats, open, onOpen, onClose, storePath, brandName }) {
  return (
    <li className="relative flex h-full" onMouseEnter={() => onOpen("__more")} onMouseLeave={onClose}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? onClose() : onOpen("__more"))}
        onFocus={() => onOpen("__more")}
        className={`${navLink} gap-0.5 ${open ? "text-app-brown after:scale-x-100" : ""}`}
      >
        More <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 w-60 rounded-b-2xl border border-t-0 border-app-line bg-white p-2 shadow-[0_18px_40px_rgba(25,20,17,0.12)]"
        >
          {cats.map((c) => (
            <Link key={c.id} role="menuitem" to={storePath(`/category/${c.slug}`)} onClick={onClose} className={menuRow}>
              {c.name}
            </Link>
          ))}
          {cats.length ? <div className="my-1 border-t border-app-line" /> : null}
          <Link role="menuitem" to={storePath("/categories")} onClick={onClose} className={`${menuRow} font-semibold`}>
            All categories
          </Link>
          <Link role="menuitem" to="/seller/signup" onClick={onClose} className={menuRow}>
            Sell on {brandName}
          </Link>
          <Link role="menuitem" to="/support" onClick={onClose} className={menuRow}>
            Help &amp; support
          </Link>
        </div>
      ) : null}
    </li>
  )
}

/**
 * Desktop (lg+) storefront header, laid out like Myntra's: one white bar with
 * the logo, bold uppercase categories (hover for subcategories), a flat search
 * box, the Shop/Quick switch and icon actions with small labels. Sticky.
 */
export default function DesktopHeader({ desktopOnly = false }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { isQuick, storePath, fulfilmentMode } = useStoreMode()
  const { effectiveLocation, displayAddressText, zoneId, setCommerceMode } = useDeliveryLocation()
  const { getCartCount } = useCart()
  const { userProfile } = useProfile()
  const { openLocationSelector } = useLocationSelector()
  const { brandName } = useBusinessSettings()
  const { categories, tree } = usePublicCategories(zoneId)
  const quickCart = useQuickCartPanel()
  const [q, setQ] = useState("")
  const [logoFailed, setLogoFailed] = useState(false)
  const [openNav, setOpenNav] = useState(null)
  const navTimer = useRef(null)

  // Keep the box in sync with the search page's ?q=.
  useEffect(() => {
    if (location.pathname.endsWith("/search")) {
      setQ(new URLSearchParams(location.search).get("q") || "")
    }
  }, [location.pathname, location.search])

  // A page change closes any open panel.
  useEffect(() => setOpenNav(null), [location.pathname])
  useEffect(() => () => clearTimeout(navTimer.current), [])

  // Hover intent: open at once, close a moment after the pointer leaves so it
  // can travel from the link into the panel.
  const openPanel = (id) => {
    clearTimeout(navTimer.current)
    setOpenNav(id)
  }
  const closePanel = () => {
    clearTimeout(navTimer.current)
    navTimer.current = setTimeout(() => setOpenNav(null), 140)
  }

  // The hint cycles through real subcategory names, as on the phone.
  const hintWords = useMemo(() => {
    const names = categories.filter((c) => c.parentId).map((c) => c.name.toLowerCase())
    return (names.length ? names : ["t-shirts", "jeans", "kurtas"]).slice(0, 8)
  }, [categories])

  // Main categories, without repeated names (the admin list can hold two "Jackets").
  const navCount = useNavCount()
  const mainCats = useMemo(() => {
    const seen = new Set()
    return tree.filter((c) => {
      const key = c.name.trim().toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [tree])
  const navCats = mainCats.slice(0, navCount)
  const moreCats = mainCats.slice(navCount)

  const signedIn = isSignedIn()
  const firstName = String(userProfile?.name || userProfile?.fullName || "").trim().split(/\s+/)[0]
  const cartCount = getCartCount()
  const area = effectiveLocation?.area?.trim() || effectiveLocation?.city || ""
  const pin = locationPincode(effectiveLocation)
  const place = area || displayAddressText || pin || ""

  const goToSearch = (term) => navigate(`${storePath("/search")}?${new URLSearchParams({ q: term }).toString()}`)

  const submitSearch = (e) => {
    e.preventDefault()
    const term = q.trim()
    if (term) goToSearch(term)
  }

  const suggestions = useSearchSuggestions({ term: q, categories, fulfilmentMode, zoneId })

  const pickSuggestion = (item) => {
    if (item.type === "product") {
      navigate(storePath(`/product/${item.id}`))
      return
    }
    if (item.type === "category") {
      setQ("")
      navigate(storePath(`/category/${item.slug}`))
      return
    }
    setQ(item.label)
    goToSearch(item.label)
  }

  const search = useSuggestionKeyboard({ items: suggestions, onPick: pickSuggestion, onSubmit: submitSearch })

  const currentPath = location.pathname.replace(/\/+$/, "")
  const isCurrent = (to) => currentPath === to.replace(/\/+$/, "")
  const cartLabel = `Bag, ${cartCount} item${cartCount === 1 ? "" : "s"}`

  return (
    // desktopOnly: on phones MobileHeader / QuickMobileHeader take over.
    <header
      className={`wh-desktop sticky top-0 z-50 border-b border-app-line bg-white font-app text-app-ink shadow-[0_4px_14px_rgba(25,20,17,0.05)] ${desktopOnly ? "hidden lg:block" : ""}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpenNav(null)
      }}
    >
      <div className="mx-auto flex h-[76px] max-w-[1680px] items-center gap-4 px-6 xl:gap-6 2xl:gap-8">
        <Link
          to={storePath("/")}
          onClick={() => clearHomeScrollState()}
          className={`flex shrink-0 items-center rounded-lg ${focusRing}`}
          aria-label={`${brandName} home`}
        >
          {logoFailed ? (
            <span className="font-app-display text-[24px] font-bold text-app-brown">{brandName}</span>
          ) : (
            <img
              src={BRAND_LOGO_ON_LIGHT}
              alt={brandName}
              className="h-[48px] w-auto max-w-[140px] object-contain"
              onError={() => setLogoFailed(true)}
            />
          )}
        </Link>

        {/* Categories. Not positioned, so each panel spans the whole header. */}
        <nav aria-label="Categories" className="h-full shrink-0 xl:ml-2">
          <ul className="flex h-full items-stretch">
            {navCats.map((c) => {
              const to = storePath(`/category/${c.slug}`)
              return (
                <NavCategory
                  key={c.id}
                  cat={c}
                  to={to}
                  current={isCurrent(to)}
                  open={openNav === c.id}
                  onOpen={openPanel}
                  onClose={closePanel}
                  storePath={storePath}
                />
              )
            })}
            <MoreMenu
              cats={moreCats}
              open={openNav === "__more"}
              onOpen={openPanel}
              onClose={closePanel}
              storePath={storePath}
              brandName={brandName}
            />
          </ul>
        </nav>

        <form role="search" onSubmit={search.submit} ref={search.boxRef} className="relative ml-auto min-w-[160px] max-w-[420px] flex-1">
          <div className="flex h-[42px] w-full items-center rounded-lg border border-transparent bg-[#F5F2EF] transition-colors focus-within:border-app-brown/50 focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(88,50,29,0.08)]">
            <Search className="ml-3.5 h-[18px] w-[18px] shrink-0 text-app-muted" aria-hidden="true" />
            <div className="relative h-full min-w-0 flex-1">
              <label className="sr-only" htmlFor="wh-search-q">
                Search {brandName}
              </label>
              <input
                id="wh-search-q"
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  search.setOpen(true)
                }}
                onFocus={() => search.setOpen(true)}
                onKeyDown={search.handleKeyDown}
                autoComplete="off"
                role="combobox"
                aria-expanded={search.open && suggestions.length > 0}
                aria-controls="wh-search-suggestions"
                aria-autocomplete="list"
                className="h-full w-full bg-transparent px-3 text-[13.5px] text-app-ink focus:outline-none"
              />
              {q ? null : (
                <RotatingSearchHint
                  words={hintWords}
                  className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 [&_span]:text-[13px]!"
                />
              )}
            </div>
          </div>
          {search.open && (
            <SearchSuggestions
              listId="wh-search-suggestions"
              items={suggestions}
              activeIndex={search.activeIndex}
              onPick={(item) => {
                search.setOpen(false)
                pickSuggestion(item)
              }}
              onHover={search.setActiveIndex}
            />
          )}
        </form>

        {/* Shop | Quick: two segments, the active store in brown. */}
        <div role="group" aria-label="Choose store" className="flex shrink-0 items-center rounded-full bg-[#F5F2EF] p-[3px] text-[12px] font-bold">
          <button
            type="button"
            onClick={() => {
              if (isQuick) setCommerceMode("standard")
            }}
            aria-pressed={!isQuick}
            aria-label={isQuick ? "Switch to Shop" : "Shop (current store)"}
            className={`flex items-center rounded-full px-3 py-1.5 transition-colors ${
              !isQuick ? "bg-app-brown text-white shadow-sm" : "text-app-muted hover:text-app-brown"
            } ${focusRing}`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isQuick) setCommerceMode("quick")
            }}
            aria-pressed={isQuick}
            aria-label={isQuick ? "Quick (current store)" : "Switch to Quick delivery"}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors ${
              isQuick ? "bg-app-brown text-white shadow-sm" : "text-app-muted hover:text-app-brown"
            } ${focusRing}`}
          >
            <Zap className="h-3.5 w-3.5 text-[#E8772E]" fill="currentColor" aria-hidden="true" />
            Quick
          </button>
        </div>

        <div className="flex h-full shrink-0 items-stretch xl:gap-1 2xl:gap-3">
          <button
            type="button"
            onClick={openLocationSelector}
            title={place ? `Deliver to ${place}` : "Set delivery location"}
            aria-label={`Deliver to ${place || "your location"}. Change delivery location`}
            className={`${actionItem} max-w-[96px]`}
          >
            <MapPin className="h-[21px] w-[21px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span className="max-w-full truncate text-[11.5px] font-bold leading-none">{place || "Location"}</span>
          </button>

          <AccountMenu firstName={firstName} signedIn={signedIn} storePath={storePath} />

          <IconLink to={storePath("/wishlist")} label="Wishlist" icon={Heart} caption="Wishlist" />

          {/* On /quick the bag opens the slide-in panel; Shop still links to /cart. */}
          {isQuick && quickCart.enabled ? (
            <IconLink
              asButton
              onClick={quickCart.openPanel}
              aria-haspopup="dialog"
              aria-expanded={quickCart.open}
              label={cartLabel}
              icon={ShoppingBag}
              badge={cartCount}
              caption="Bag"
            />
          ) : (
            <IconLink to={storePath("/cart")} label={cartLabel} icon={ShoppingBag} badge={cartCount} caption="Bag" />
          )}
        </div>
      </div>
    </header>
  )
}
