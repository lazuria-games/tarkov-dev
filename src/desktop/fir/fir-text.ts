import type { LabelNoun } from "../labels/LabelChips";

// Module-level so memoized components see the same objects on every render.
export const CATEGORY_NOUN: LabelNoun = { one: "category", many: "categories" };
export const ITEM_NOUN: LabelNoun = { one: "item", many: "items" };
