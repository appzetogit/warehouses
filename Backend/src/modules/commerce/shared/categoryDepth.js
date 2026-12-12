import mongoose from 'mongoose';
import { Category } from '../admin/models/category.model.js';

/**
 * Categories go three levels deep at most:
 *   1 Category      Men
 *   2 Sub category  Jeans and Trousers
 *   3 Product type  Jeans, Trousers, Cargo
 */
export const MAX_CATEGORY_DEPTH = 3;

const toObjectIds = (ids) =>
    [...new Set((Array.isArray(ids) ? ids : [ids]).map((id) => String(id || '')).filter((id) => mongoose.Types.ObjectId.isValid(id)))]
        .map((id) => new mongoose.Types.ObjectId(id));

/**
 * The given categories plus everything under them (sub categories and their
 * product types), as ObjectIds. Products sit on any level, so browsing "Men"
 * has to reach a pair of jeans filed under Men > Jeans and Trousers > Jeans.
 */
export async function categoryIdsWithDescendants(ids) {
    const start = toObjectIds(ids);
    const seen = new Set(start.map(String));
    const out = [...start];
    let frontier = start;
    for (let depth = 1; depth < MAX_CATEGORY_DEPTH && frontier.length; depth += 1) {
        const children = await Category.find({ parentId: { $in: frontier } }).select('_id').lean();
        frontier = children.map((c) => c._id).filter((id) => !seen.has(String(id)));
        frontier.forEach((id) => seen.add(String(id)));
        out.push(...frontier);
    }
    return out;
}

/**
 * Same as above for a list already in memory (each item has `_id` and
 * `parentId`). Returns the matching items.
 */
export function descendantsInList(categories, rootIds) {
    const wanted = new Set([...rootIds].map(String));
    for (let depth = 1; depth < MAX_CATEGORY_DEPTH; depth += 1) {
        let grew = false;
        for (const c of categories) {
            if (c.parentId && wanted.has(String(c.parentId)) && !wanted.has(String(c._id))) {
                wanted.add(String(c._id));
                grew = true;
            }
        }
        if (!grew) break;
    }
    return categories.filter((c) => wanted.has(String(c._id)));
}

/** How deep a category sits: 1 for a main category, 2 for a sub category, 3 for a product type. */
export async function categoryDepth(id) {
    let depth = 0;
    let cur = id;
    const seen = new Set();
    while (cur && depth <= MAX_CATEGORY_DEPTH + 1 && !seen.has(String(cur))) {
        seen.add(String(cur));
        const doc = await Category.findById(cur).select('parentId').lean();
        if (!doc) break;
        depth += 1;
        cur = doc.parentId || null;
    }
    return depth;
}

/** Levels in the branch below a category, counting itself: 1 when it has no children. */
export async function categorySubtreeHeight(id) {
    let height = 1;
    let frontier = toObjectIds([id]);
    while (frontier.length && height <= MAX_CATEGORY_DEPTH) {
        const children = await Category.find({ parentId: { $in: frontier } }).select('_id').lean();
        if (!children.length) break;
        height += 1;
        frontier = children.map((c) => c._id);
    }
    return height;
}
