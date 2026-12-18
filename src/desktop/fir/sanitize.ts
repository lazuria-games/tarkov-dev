import { sanitizeLabelSet } from "../labels/labels";
import { isPlainObject } from "../tracker/import";
import { positiveWholeEntries } from "./import";
import { sanitizeRules } from "./rules";
import { emptyFirData, type FirData } from "./types";

// Reads the fir part of the progress file. Each field with the wrong shape falls back to its
// default on its own.
export function sanitizeFirData(raw: unknown): FirData {
    if (!isPlainObject(raw)) {
        return emptyFirData;
    }
    const categories = sanitizeLabelSet(raw.categories);
    return {
        built: positiveWholeEntries(raw.built),
        owned: positiveWholeEntries(raw.owned),
        showNonFir: typeof raw.showNonFir === "boolean" ? raw.showNonFir : false,
        categories,
        rules: sanitizeRules(
            raw.rules,
            categories.labels.map((label) => label.id),
        ),
        ignoredQuests: Array.isArray(raw.ignoredQuests)
            ? [...new Set(raw.ignoredQuests.filter((id): id is string => typeof id === "string" && id !== ""))]
            : [],
    };
}
