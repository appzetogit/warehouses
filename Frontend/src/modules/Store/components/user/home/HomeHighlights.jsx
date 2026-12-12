import { useMemo } from "react"
import { Link } from "react-router-dom"
import { BadgeCheck, Shirt, Store, Tag, Zap } from "lucide-react"
import { useStoreMode } from "@store/context/StoreModeContext"
import { categorySlugOf } from "@store/utils/categorySlug"
import { categoryImage } from "./homeCatalogue"

/**
 * The home page's top blocks from the brand mockup: the five promises strip
 * above the banner, then "Shop by Category" (main categories as photo tiles)
 * and the "Fashion in 30 Minutes" bar below it.
 */

const PROMISES = [
  { Icon: Zap, bold: "30 Min", text: "Delivery in Indore", filled: true },
  { Icon: BadgeCheck, text: "Trendy Collections" },
  { Icon: Shirt, text: "Fashion for Everyone" },
  { Icon: Store, text: "Support Local Stores" },
  { Icon: Tag, text: "Affordable Prices", filled: true },
]

export function PromiseStrip() {
  return (
    <section aria-label="Why shop with us" className="relative font-app lg:px-0">
      {/* Brown swooshes peeking out at both ends (desktop). */}
      <span
        aria-hidden="true"
        className="absolute inset-y-3 -left-1 hidden w-24 rounded-l-[48px] rounded-r-[60%] bg-app-brown lg:block"
      />
      <span
        aria-hidden="true"
        className="absolute inset-y-3 -right-1 hidden w-24 rounded-r-[48px] rounded-l-[60%] bg-app-brown lg:block"
      />
      <ul className="relative flex items-center overflow-x-auto bg-app-tint px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-10 lg:justify-between lg:overflow-visible lg:rounded-full lg:border lg:border-app-line lg:bg-[#FBF6F1] lg:px-12 lg:py-5 lg:shadow-[0_4px_14px_rgba(25,20,17,0.08)]">
        {PROMISES.map(({ Icon, bold, text, filled }, i) => (
          <li key={text} className="flex shrink-0 items-center">
            {i > 0 ? <span aria-hidden="true" className="mx-3 h-7 w-px bg-app-brown/40 lg:mx-6 lg:h-11" /> : null}
            <span className="flex items-center gap-2 lg:gap-3.5">
              <Icon
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-app-brown-deep lg:h-10 lg:w-10"
                strokeWidth={filled ? 1.5 : 1.8}
                fill={filled ? "currentColor" : "none"}
              />
              <span className="text-[11.5px] leading-tight text-app-ink lg:text-[17px]">
                {bold ? <span className="block font-bold lg:text-[19px]">{bold}</span> : null}
                <span className="block max-w-[11ch] lg:max-w-[12ch]">{text}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// The mockup's order. A category with one of these names takes its slot;
// whatever is missing is filled from the other main categories.
const PREFERRED = [["men"], ["women"], ["kids"], ["footwear"], ["accessories"], ["bags"], ["cosmetics", "beauty", "makeup"]]

/** Main categories as square photos, seven of them plus "View All". */
export function CategoryGrid({ categories = [], groups }) {
  const { storePath } = useStoreMode()
  const tiles = useMemo(() => {
    const seen = new Set()
    const mains = categories
      .filter((c) => c?.name && !c.parentId)
      .filter((c) => {
        const key = c.name.trim().toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    const byName = new Map(mains.map((c) => [c.name.trim().toLowerCase(), c]))
    const picked = PREFERRED.map((names) => names.map((n) => byName.get(n)).find(Boolean)).filter(Boolean)
    const rest = mains.filter((c) => !picked.includes(c))
    return [...picked, ...rest].slice(0, 7)
  }, [categories])
  if (!tiles.length) return null

  const label = "mt-1.5 block truncate text-center text-[12px] font-semibold text-app-ink lg:mt-2.5 lg:text-[15px]"
  return (
    <section aria-label="Shop by category" className="px-4 font-app lg:px-0">
      <h2 className="mb-3 text-[18px] font-bold text-app-ink lg:mb-4 lg:text-[24px]">Shop by Category</h2>
      <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5 lg:grid-cols-8 lg:gap-x-5">
        {tiles.map((c) => {
          const image = categoryImage(c) || groups?.get(String(c.id))?.cover || ""
          return (
            <Link key={c.id} to={storePath(`/category/${categorySlugOf(c)}`)} className="group min-w-0 active:scale-[0.97]">
              <span className="block aspect-square overflow-hidden rounded-2xl bg-app-alt lg:rounded-[20px] lg:shadow-[0_2px_8px_rgba(25,20,17,0.06)]">
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover lg:transition-transform lg:duration-300 lg:group-hover:scale-[1.05]"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center text-[22px] font-bold text-app-brown" aria-hidden="true">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </span>
              <span className={`${label} group-hover:text-app-brown`}>{c.name}</span>
            </Link>
          )
        })}
        <Link to={storePath("/categories")} className="group min-w-0 active:scale-[0.97]">
          <span className="flex aspect-square items-center justify-center rounded-2xl bg-app-champagne transition-colors group-hover:bg-[#E2B385] lg:rounded-[20px]">
            <span aria-hidden="true" className="grid grid-cols-2 gap-1 lg:gap-1.5">
              {[0, 1, 2, 3].map((n) => (
                <span key={n} className="h-2.5 w-2.5 rounded-full border-2 border-app-brown-deep lg:h-3.5 lg:w-3.5" />
              ))}
            </span>
          </span>
          <span className={label}>View All</span>
        </Link>
      </div>
    </section>
  )
}

export function FastFashionBar() {
  return (
    <section aria-label="Fashion in 30 minutes" className="px-4 font-app lg:px-0">
      <div className="flex items-center justify-center gap-3 rounded-xl bg-app-brown px-4 py-3.5 text-white lg:rounded-2xl lg:py-5">
        <Zap aria-hidden="true" className="h-5 w-5 shrink-0 text-app-champagne lg:h-7 lg:w-7" />
        <span className="leading-tight">
          <span className="block text-[15px] font-bold lg:text-[20px]">Fashion in 30 Minutes</span>
          <span className="block text-[12px] text-white/80 lg:text-[14px]">Your city. Your style. Delivered fast.</span>
        </span>
      </div>
    </section>
  )
}
