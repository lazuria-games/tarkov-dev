import type { ImportedProgress } from "./types";

const PROGRESS_VERSION = 1;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

// Keeps only the parts of an import that have the right shape: string quest ids and
// positive whole owned counts.
export function cleanImported(raw: { done: unknown; owned: unknown }): ImportedProgress {
    const done = Array.isArray(raw.done) ? raw.done.filter((id): id is string => typeof id === "string") : [];
    const owned: Record<string, number> = {};
    if (isPlainObject(raw.owned)) {
        for (const [id, count] of Object.entries(raw.owned)) {
            if (typeof count === "number" && Number.isInteger(count) && count > 0) {
                owned[id] = count;
            }
        }
    }
    return { done: [...new Set(done)], owned };
}

// Reads a Quest Viewer export (quest-progress-YYYY-MM-DD.json). Throws an Error whose
// message can be shown to the player.
export function parseQuestViewerProgress(text: string): ImportedProgress {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("Not a JSON file.");
    }
    if (!isPlainObject(data) || !Array.isArray(data.done) || !isPlainObject(data.owned)) {
        throw new Error("Not a Quest Viewer progress file.");
    }
    if (data.version !== PROGRESS_VERSION) {
        throw new Error(`Unsupported progress version: ${String(data.version)}.`);
    }
    return cleanImported({ done: data.done, owned: data.owned });
}

export { isPlainObject };
