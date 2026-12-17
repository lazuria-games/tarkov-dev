import { isPlainObject } from "../tracker/import";
import { emptyLabelSet, type Label, type LabelSet } from "./types";

export const MAX_LABEL_NAME = 40;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Why a name can't be used, or null when it can. `exceptId` is the label being renamed.
export function labelNameError(set: LabelSet, name: string, exceptId?: string): string | null {
    const trimmed = name.trim();
    if (!trimmed) return "Enter a name.";
    if (trimmed.length > MAX_LABEL_NAME) return `Use at most ${MAX_LABEL_NAME} characters.`;
    if (set.labels.some((label) => label.id !== exceptId && sameName(label.name, trimmed))) {
        return "That name is already in use.";
    }
    return null;
}

// The functions below never mutate their input: they run on Immer drafts too.
// A refused change returns the set it received.
export function createLabel(set: LabelSet, id: string, name: string): LabelSet {
    if (labelNameError(set, name) || set.labels.some((label) => label.id === id)) return set;
    return { ...set, labels: [...set.labels, { id, name: name.trim() }] };
}

export function renameLabel(set: LabelSet, id: string, name: string): LabelSet {
    if (!set.labels.some((label) => label.id === id) || labelNameError(set, name, id)) return set;
    return {
        ...set,
        labels: set.labels.map((label) => (label.id === id ? { id, name: name.trim() } : label)),
    };
}

export function deleteLabel(set: LabelSet, id: string): LabelSet {
    if (!set.labels.some((label) => label.id === id)) return set;
    const assigned: Record<string, string[]> = {};
    for (const [target, ids] of Object.entries(set.assigned)) {
        const kept = ids.filter((labelId) => labelId !== id);
        if (kept.length > 0) assigned[target] = kept;
    }
    return { labels: set.labels.filter((label) => label.id !== id), assigned };
}

export function toggleLabel(set: LabelSet, targetId: string, labelId: string): LabelSet {
    if (!set.labels.some((label) => label.id === labelId)) return set;
    const current = set.assigned[targetId] ?? [];
    if (!current.includes(labelId)) {
        return { ...set, assigned: { ...set.assigned, [targetId]: [...current, labelId] } };
    }
    const assigned = { ...set.assigned };
    const kept = current.filter((id) => id !== labelId);
    if (kept.length > 0) assigned[targetId] = kept;
    else delete assigned[targetId];
    return { ...set, assigned };
}

// The order labels are shown in, everywhere: A→Z, ignoring case.
export function sortedLabels<T extends Label>(labels: T[]): T[] {
    return [...labels].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

// A target's labels, given the ids assigned to it.
export function labelsOf(labels: Label[], ids: string[] | undefined): Label[] {
    return ids ? sortedLabels(labels.filter((label) => ids.includes(label.id))) : [];
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Keeps only well-formed labels (first one wins on a repeated id or name, a name is cut to the
// limit) and only the assignments that point at a kept label.
export function sanitizeLabelSet(raw: unknown): LabelSet {
    if (!isPlainObject(raw)) return emptyLabelSet;
    const labels: Label[] = [];
    if (Array.isArray(raw.labels)) {
        for (const entry of raw.labels) {
            if (!isPlainObject(entry) || typeof entry.id !== "string" || typeof entry.name !== "string") continue;
            const name = entry.name.trim().slice(0, MAX_LABEL_NAME).trim();
            if (!entry.id || !name) continue;
            if (labels.some((label) => label.id === entry.id || sameName(label.name, name))) continue;
            labels.push({ id: entry.id, name });
        }
    }
    const assigned: Record<string, string[]> = {};
    if (isPlainObject(raw.assigned)) {
        for (const [target, ids] of Object.entries(raw.assigned)) {
            if (!Array.isArray(ids)) continue;
            const kept = ids.filter(
                (id, index): id is string =>
                    typeof id === "string" && ids.indexOf(id) === index && labels.some((label) => label.id === id),
            );
            if (kept.length > 0) assigned[target] = kept;
        }
    }
    return { labels, assigned };
}
