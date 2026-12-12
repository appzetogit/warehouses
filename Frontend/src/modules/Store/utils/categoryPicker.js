/**
 * Category -> Subcategory -> Product type picker for the seller and admin
 * product forms.
 *
 * Built from the flat category list the APIs return (each entry has
 * `parentId`, null for a main category). A subcategory whose main is not in the
 * list is shown as a main, so nothing a store may use is hidden. Mains that
 * share a name ("Women" twice on the live store) get a distinguishing label
 * instead of one being dropped.
 */

const idOf = (c) => String(c?.id || c?._id || "")

export function buildCategoryPicker(list = []) {
  const items = (Array.isArray(list) ? list : [])
    .map((c) => ({
      id: idOf(c),
      name: String(c?.name || "").trim(),
      parentId: c?.parentId ? String(c.parentId?._id || c.parentId) : "",
      image: c?.image || "",
    }))
    .filter((c) => c.id && c.name)
  const byId = new Map(items.map((c) => [c.id, c]))
  const isRoot = (c) => !c.parentId || !byId.has(c.parentId)
  // A sub category sits under a main; a product type sits under a sub category.
  const isChild = (c) => !isRoot(c) && isRoot(byId.get(c.parentId))
  const isType = (c) => !isRoot(c) && isChild(byId.get(c.parentId))

  for (const c of items) {
    if (isChild(c)) c.children = items.filter((k) => isType(k) && k.parentId === c.id)
  }
  const mains = items
    .filter((c) => isRoot(c))
    .map((c) => ({ ...c, children: items.filter((k) => isChild(k) && k.parentId === c.id) }))

  // Disambiguate duplicate names: "Women (6 subcategories)" vs "Women".
  const counts = new Map()
  for (const m of mains) {
    const key = m.name.toLowerCase()
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const used = new Map()
  for (const m of mains) {
    let label = m.name
    if (counts.get(m.name.toLowerCase()) > 1 && m.children.length) {
      label = `${m.name} (${m.children.length} subcategor${m.children.length === 1 ? "y" : "ies"})`
    }
    const key = label.toLowerCase()
    const n = (used.get(key) || 0) + 1
    used.set(key, n)
    m.label = n > 1 ? `${label} #${n}` : label
  }

  const mainById = new Map(mains.map((m) => [m.id, m]))
  return { mains, byId, mainById }
}

/** { mainId, subId, typeId } for a stored categoryId ("" when unknown / none). */
export function splitCategoryId(picker, categoryId) {
  const id = String(categoryId || "")
  const none = { mainId: "", subId: "", typeId: "" }
  if (!id || !picker?.byId?.has(id)) return none
  if (picker.mainById.has(id)) return { ...none, mainId: id }
  const node = picker.byId.get(id)
  if (picker.mainById.has(node.parentId)) return { ...none, mainId: node.parentId, subId: id }
  const sub = picker.byId.get(node.parentId)
  return { mainId: sub?.parentId || "", subId: node.parentId, typeId: id }
}

/** Product types under a sub category (empty when it has none or is unknown). */
export function typesOf(picker, subId) {
  return picker?.byId?.get(String(subId || ""))?.children || []
}

/** Subcategories of a main (empty when it has none or is unknown). */
export function childrenOf(picker, mainId) {
  return picker?.mainById?.get(String(mainId || ""))?.children || []
}
