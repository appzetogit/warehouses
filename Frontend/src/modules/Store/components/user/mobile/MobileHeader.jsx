import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, Bell, ChevronDown, Heart, LayoutGrid, MapPin, Mic, Search, ShoppingBag, Zap } from "lucide-react"
import { useCart } from "@store/context/CartContext"
import { useDeliveryLocation } from "@store/context/DeliveryLocationContext"
import { useStoreMode } from "@store/context/StoreModeContext"
import { useLocationSelector } from "../UserLayout"
import SearchSuggestions, { useSearchSuggestions, useSuggestionKeyboard } from "../desktop/SearchSuggestions"
import { usePublicCategories } from "../desktop/useDesktopShell"
import RotatingSearchHint from "./RotatingSearchHint"

/**
 * The phone header, in the desktop header's Myntra-style look: a white bar
 * with the logo (a back arrow on inner pages), the Shop/Quick switch, bell,
 * wishlist and bag; a slim "Deliver to" strip; a flat search box; and on a
 * home page a row of round category photos with a gradient ring. Past ~90px
 * of scroll the big header has gone and a compact search bar slides in.
 *
 * Categories are reached through the circles and the Categories tab, so there
 * is no menu drawer. Inner pages draw their own top bar (MobileTopBar).
 */

const SpeechRecognition =
  typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null

const STICKY_AFTER = 90 // px of scroll before the compact bar shows

const slugify = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

// Category photos: a gradient ring (as on the desktop home) around a white-edged circle.
const ring = "shrink-0 rounded-full bg-[linear-gradient(135deg,#F6B26B_0%,#E8772E_45%,#7B4B2A_100%)] p-[2px]"
const circle = "flex h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-full border-2 border-white"

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-brown"

/** A 32x38 header icon (bell, heart, bag) with an optional count badge. */
function HeaderIcon({ to, label, icon: Icon, badge = 0 }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`relative flex h-[38px] w-8 shrink-0 items-center justify-center rounded-full text-app-ink active:bg-black/5 ${focusRing}`}
    >
      <Icon className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden="true" />
      {badge > 0 ? (
        <span
          key={badge}
          className="wh-pop absolute right-px top-1 flex h-[13px] min-w-[13px] items-center justify-center rounded-full bg-app-brown-badge px-[3px] text-[9px] font-bold leading-none text-white"
        >
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Link>
  )
}

export default function MobileHeader() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const isHome = pathname === "/" || /^\/quick\/?$/.test(pathname)
  const { storePath, fulfilmentMode, isQuick } = useStoreMode()
  const { effectiveLocation, setCommerceMode, zoneId } = useDeliveryLocation()
  const { openLocationSelector } = useLocationSelector()
  const { getCartCount } = useCart()
  const cartCount = getCartCount()
  const { categories } = usePublicCategories(zoneId)
  const inputRef = useRef(null)

  const [q, setQ] = useState("")
  const [listening, setListening] = useState(false)
  const [compact, setCompact] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)

  const place = effectiveLocation?.area || effectiveLocation?.city || ""

  // The hint cycles through real category names, so it suggests things you can buy.
  const words = useMemo(() => {
    const names = categories.filter((c) => c.parentId).map((c) => c.name.toLowerCase())
    return (names.length ? names : ["t-shirts", "jeans", "kurtas"]).slice(0, 8)
  }, [categories])

  // As in the app: the top-level categories first, then every sub-category,
  // once per name (the admin list can hold the same category twice).
  const circles = useMemo(() => {
    const seen = new Set()
    return [...categories.filter((c) => !c.parentId), ...categories.filter((c) => c.parentId)].filter((c) => {
      const key = c.name.trim().toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [categories])

  // The big header scrolls away; past STICKY_AFTER the compact bar takes over.
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > STICKY_AFTER)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const goToSearch = (term) => navigate(`${storePath("/search")}?${new URLSearchParams({ q: term })}`)
  const suggestions = useSearchSuggestions({ term: q, categories, fulfilmentMode, zoneId })
  const pick = (item) => {
    if (item.type === "product") return navigate(storePath(`/product/${item.id}`))
    if (item.type === "category") return navigate(storePath(`/category/${slugify(item.label)}`))
    setQ(item.label)
    return goToSearch(item.label)
  }
  const search = useSuggestionKeyboard({
    items: suggestions,
    onPick: pick,
    onSubmit: (e) => {
      e.preventDefault()
      if (q.trim()) goToSearch(q.trim())
    },
  })

  const listen = () => {
    if (!SpeechRecognition || listening) return
    const rec = new SpeechRecognition()
    rec.lang = "en-IN"
    rec.interimResults = false
    rec.maxAlternatives = 1
    rec.onresult = (event) => {
      const said = event.results?.[0]?.[0]?.transcript?.trim()
      if (said) {
        setQ(said)
        goToSearch(said)
      }
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    setListening(true)
    rec.start()
  }

  // The compact bar's search goes back to the real field at the top.
  const focusSearch = () => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" })
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      search.setOpen(true)
    })
  }

  const micButton = SpeechRecognition ? (
    <button
      type="button"
      onClick={listen}
      aria-label={listening ? "Listening" : "Search by voice"}
      className={`shrink-0 rounded-full px-[3px] py-1 text-app-ink ${focusRing} ${listening ? "wh-blink" : ""}`}
    >
      <Mic className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
    </button>
  ) : null

  // The flat grey search box, as on the desktop header.
  const pill =
    "flex h-[42px] w-full items-center gap-2 rounded-lg border border-transparent bg-[#F5F2EF] px-3 transition-colors"
  const cartLabel = `Cart, ${cartCount} item${cartCount === 1 ? "" : "s"}`
  const segment = (on) =>
    `flex items-center gap-[3px] rounded-full px-2.5 py-[5px] transition-colors ${on ? "bg-app-brown text-white shadow-sm" : "text-app-muted"} ${focusRing}`

  return (
    <>
      <header className="relative z-50 w-full border-b border-app-line bg-white font-app text-app-ink lg:hidden">
        {/* Logo (or back) on the left; Shop/Quick, bell, wishlist and bag on the right */}
        <div className="flex h-[56px] items-center gap-1 pl-2 pr-1.5">
          {isHome ? null : (
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-black/5 ${focusRing}`}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <Link to={storePath("/")} aria-label="Home" className={`flex shrink-0 items-center rounded-md px-1 ${focusRing}`}>
            {logoFailed ? (
              <span className="font-app-display text-[19px] font-bold text-app-brown">The Warehousess</span>
            ) : (
              <img
                src="/brand/logo-on-light.png"
                alt="The Warehousess"
                className="h-[38px] w-auto max-w-[96px] object-contain"
                onError={() => setLogoFailed(true)}
              />
            )}
          </Link>
          <div className="flex-1" />
          <div role="group" aria-label="Choose store" className="flex shrink-0 items-center rounded-full bg-[#F5F2EF] p-[2px] text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                if (isQuick) setCommerceMode("standard")
              }}
              aria-pressed={!isQuick}
              aria-label={isQuick ? "Switch to Shop" : "Shop (current store)"}
              className={segment(!isQuick)}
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
              className={segment(isQuick)}
            >
              <Zap className="h-3 w-3 text-[#E8772E]" fill="currentColor" aria-hidden="true" />
              Quick
            </button>
          </div>
          <HeaderIcon to="/notifications" label="Notifications" icon={Bell} />
          <HeaderIcon to={storePath("/wishlist")} label="Wishlist" icon={Heart} />
          <HeaderIcon to={storePath("/cart")} label={cartLabel} icon={ShoppingBag} badge={cartCount} />
        </div>

        {/* Deliver to …: a slim tinted strip, as on Myntra */}
        <button
          type="button"
          onClick={openLocationSelector}
          aria-label={`Deliver to ${place || "your location"}. Change delivery location`}
          className={`flex h-[34px] w-full items-center gap-1.5 bg-[#FBF5EF] px-3.5 text-left ${focusRing}`}
        >
          <MapPin className="h-4 w-4 shrink-0 text-app-brown" strokeWidth={2.2} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[12.5px]">
            <span className="text-app-muted">Deliver to </span>
            <span className="font-bold">{place || "Set delivery location"}</span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-app-muted" aria-hidden="true" />
        </button>

        <div className="relative">
          {/* Search */}
          <div className="px-3 pb-2 pt-2.5">
            <form role="search" onSubmit={search.submit} ref={search.boxRef} className="relative min-w-0">
              <div className={`${pill} focus-within:border-app-line focus-within:bg-white`}>
                <Search className="h-[19px] w-[19px] shrink-0 text-app-muted" aria-hidden="true" />
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="wh-mobile-search" className="sr-only">
                    Search
                  </label>
                  <input
                    ref={inputRef}
                    id="wh-mobile-search"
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
                    aria-controls="wh-mobile-suggestions"
                    aria-autocomplete="list"
                    className="h-[30px] w-full bg-transparent text-[13px] text-app-ink focus:outline-none"
                  />
                  {q ? null : (
                    <RotatingSearchHint words={words} className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2" />
                  )}
                </div>
                {micButton}
              </div>
              {search.open ? (
                <SearchSuggestions
                  listId="wh-mobile-suggestions"
                  items={suggestions}
                  activeIndex={search.activeIndex}
                  onPick={(item) => {
                    search.setOpen(false)
                    pick(item)
                  }}
                  onHover={search.setActiveIndex}
                />
              ) : null}
            </form>
          </div>

          {/* Round category photos with the desktop's gradient ring: "All", then the categories */}
          {isHome ? (
            <nav
              aria-label="Categories"
              className="flex items-start gap-0.5 overflow-x-auto px-2 pb-2.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <Link
                to={storePath("/categories")}
                className={`group flex w-[66px] shrink-0 flex-col items-center rounded-lg ${focusRing}`}
              >
                <span className={ring}>
                  <span className={`${circle} bg-app-brown`}>
                    <LayoutGrid className="h-5 w-5 text-white" fill="currentColor" aria-hidden="true" />
                  </span>
                </span>
                <span className="mt-1 max-w-[66px] truncate px-1 text-[11px] font-bold leading-tight">All</span>
              </Link>
              {circles.map((c) => (
                <Link
                  key={c.id}
                  to={storePath(`/category/${slugify(c.name)}`)}
                  className={`group flex w-[66px] shrink-0 flex-col items-center rounded-lg active:scale-95 ${focusRing}`}
                >
                  <span className={ring}>
                    <span className={`${circle} bg-app-alt`}>
                      {c.image ? (
                        <img src={c.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-[15px] font-semibold text-app-muted" aria-hidden="true">
                          {c.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="mt-1 max-w-[66px] truncate px-1 text-[11px] font-semibold leading-tight">{c.name}</span>
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </header>

      {/* Compact search, pinned once the big header has scrolled away (_StickySearch) */}
      <div
        aria-hidden={!compact}
        className={`fixed inset-x-0 top-0 z-50 flex items-center gap-1 border-b border-app-line bg-white pb-2 pl-3 pr-2 pt-[calc(8px+env(safe-area-inset-top))] font-app text-app-ink shadow-[0_4px_14px_rgba(25,20,17,0.06)] transition-[transform,opacity,visibility] duration-200 ease-out motion-reduce:transition-none lg:hidden ${
          compact ? "visible translate-y-0 opacity-100" : "invisible pointer-events-none -translate-y-full opacity-0"
        }`}
      >
        <div className={`${pill} min-w-0 flex-1`}>
          <button
            type="button"
            onClick={focusSearch}
            aria-label="Search"
            className={`flex min-w-0 flex-1 items-center gap-1.5 self-stretch rounded-full text-left ${focusRing}`}
          >
            <Search className="h-[19px] w-[19px] shrink-0 text-app-muted" aria-hidden="true" />
            <RotatingSearchHint words={words} className="min-w-0 flex-1" />
          </button>
          {micButton}
        </div>
        <HeaderIcon to={storePath("/wishlist")} label="Wishlist" icon={Heart} />
        <HeaderIcon to={storePath("/cart")} label={cartLabel} icon={ShoppingBag} badge={cartCount} />
      </div>
    </>
  )
}
