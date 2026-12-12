import { isPlainObject } from "../tracker/import";
import type { BuiltLevels } from "./types";

const PROGRESS_VERSION = 1;

const isPositiveWhole = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value > 0;

// Keeps the entries whose value is a positive whole number.
export function positiveWholeEntries(raw: unknown): Record<string, number> {
    const result: Record<string, number> = {};
    if (isPlainObject(raw)) {
        for (const [key, value] of Object.entries(raw)) {
            if (isPositiveWhole(value)) {
                result[key] = value;
            }
        }
    }
    return result;
}

// Reads a Hideout Viewer export. Throws an Error whose message can be shown to the player.
export function parseHideoutViewerProgress(text: string): { built: BuiltLevels; owned: Record<string, number> } {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("Not a JSON file.");
    }
    if (!isPlainObject(data) || !isPlainObject(data.built) || !isPlainObject(data.owned)) {
        throw new Error("Not a Hideout Viewer progress file.");
    }
    if (data.version !== PROGRESS_VERSION) {
        throw new Error(`Unsupported progress version: ${String(data.version)}.`);
    }
    return { built: positiveWholeEntries(data.built), owned: positiveWholeEntries(data.owned) };
}
