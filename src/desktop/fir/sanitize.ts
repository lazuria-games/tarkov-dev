import { sanitizeLabelSet } from "../labels/labels";
import { isPlainObject } from "../tracker/import";
import { positiveWholeEntries } from "./import";
import { emptyFirData, type FirData } from "./types";

// Reads the fir part of the progress file. Each field with the wrong shape falls back to its
// default on its own.
export function sanitizeFirData(raw: unknown): FirData {
    if (!isPlainObject(raw)) {
        return emptyFirData;
    }
    return {
        built: positiveWholeEntries(raw.built),
        owned: positiveWholeEntries(raw.owned),
        showNonFir: typeof raw.showNonFir === "boolean" ? raw.showNonFir : false,
        categories: sanitizeLabelSet(raw.categories),
        rules: {},
        ignoredQuests: Array.isArray(raw.ignoredQuests)
            ? [...new Set(raw.ignoredQuests.filter((id): id is string => typeof id === "string" && id !== ""))]
            : [],
    };
}
