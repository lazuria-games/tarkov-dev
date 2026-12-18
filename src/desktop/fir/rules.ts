import { isPlainObject } from "../tracker/import";
import type { HandbookCategory } from "./categories";
import type { FirItem, FirQuest, FirSource, FirStation } from "./types";

// What adds items to one of the player's categories: an item matches when any include does.
export type CategoryRule =
    | { kind: "handbook" | "trader" | "quest" | "station"; id: string }
    | { kind: "stationLevel"; id: string; level: number };
export type CategoryRules = Record<string, CategoryRule[]>; // category id → includes

export type RuleContext = { items: Map<string, FirItem>; handbook: Map<string, HandbookCategory> };
export type RuleNames = {
    handbook: Map<string, string>;
    trader: Map<string, string>;
    quest: Map<string, string>;
    station: Map<string, string>;
};

const KINDS: Record<CategoryRule["kind"], string> = {
    handbook: "Handbook",
    trader: "Trader",
    quest: "Quest",
    station: "Station",
    stationLevel: "Station level",
};

const levelOf = (rule: CategoryRule) => (rule.kind === "stationLevel" ? rule.level : null);

export const sameRule = (a: CategoryRule, b: CategoryRule): boolean =>
    a.kind === b.kind && a.id === b.id && levelOf(a) === levelOf(b);

// These never mutate their input: they run on Immer drafts too. A refused change returns its input.
export function addRule(rules: CategoryRules, labelId: string, rule: CategoryRule): CategoryRules {
    const current = rules[labelId] ?? [];
    if (current.some((r) => sameRule(r, rule))) return rules;
    return { ...rules, [labelId]: [...current, rule] };
}

export function removeRule(rules: CategoryRules, labelId: string, rule: CategoryRule): CategoryRules {
    const current = rules[labelId];
    if (!current?.some((r) => sameRule(r, rule))) return rules;
    const kept = current.filter((r) => !sameRule(r, rule));
    const next = { ...rules };
    if (kept.length > 0) next[labelId] = kept;
    else delete next[labelId];
    return next;
}

function sanitizeRule(raw: unknown): CategoryRule | null {
    if (!isPlainObject(raw) || typeof raw.id !== "string" || raw.id === "") return null;
    if (raw.kind === "stationLevel") {
        const level = raw.level;
        return typeof level === "number" && Number.isInteger(level) && level >= 1
            ? { kind: "stationLevel", id: raw.id, level }
            : null;
    }
    if (raw.kind === "handbook" || raw.kind === "trader" || raw.kind === "quest" || raw.kind === "station") {
        return { kind: raw.kind, id: raw.id };
    }
    return null;
}

// Keeps the well-formed includes of existing categories, each once.
export function sanitizeRules(raw: unknown, labelIds: string[]): CategoryRules {
    if (!isPlainObject(raw)) return {};
    let rules: CategoryRules = {};
    for (const [labelId, list] of Object.entries(raw)) {
        if (!labelIds.includes(labelId) || !Array.isArray(list)) continue;
        for (const entry of list) {
            const rule = sanitizeRule(entry);
            if (rule) rules = addRule(rules, labelId, rule);
        }
    }
    return rules;
}

// Whether the item is in the category or one of its subcategories.
export function inHandbookCategory(
    item: FirItem | undefined,
    categoryId: string,
    handbook: Map<string, HandbookCategory>,
): boolean {
    for (const { id } of item?.handbookCategories ?? []) {
        const seen = new Set<string>();
        for (let c = handbook.get(id); c && !seen.has(c.id); c = handbook.get(c.parent ?? "")) {
            if (c.id === categoryId) return true;
            seen.add(c.id);
        }
    }
    return false;
}

export function ruleMatches(rule: CategoryRule, itemIds: string[], sources: FirSource[], ctx: RuleContext): boolean {
    if (rule.kind === "handbook") {
        return itemIds.some((id) => inHandbookCategory(ctx.items.get(id), rule.id, ctx.handbook));
    }
    return sources.some(({ origin }) => {
        switch (rule.kind) {
            case "trader":
                return origin.kind === "quest" && origin.traderId === rule.id;
            case "quest":
                return origin.kind === "quest" && origin.questId === rule.id;
            case "station":
                return origin.kind === "hideout" && origin.stationId === rule.id;
            case "stationLevel":
                return origin.kind === "hideout" && origin.stationId === rule.id && origin.level === rule.level;
        }
    });
}

export function ruleNames(quests: FirQuest[], stations: FirStation[], handbook: HandbookCategory[]): RuleNames {
    const trader = new Map<string, string>();
    for (const q of quests) if (q.trader.id) trader.set(q.trader.id, q.trader.name ?? "Unknown trader");
    return {
        handbook: new Map(handbook.map((c) => [c.id, c.name])),
        trader,
        quest: new Map(quests.map((q) => [q.id, q.name])),
        station: new Map(stations.map((s) => [s.id, s.name])),
    };
}

// "Station level: Lavatory 3"; a target the data no longer has reads "Unknown (<id>)".
export function ruleText(rule: CategoryRule, names: RuleNames): string {
    const map = rule.kind === "stationLevel" ? names.station : names[rule.kind];
    const name = map.get(rule.id) ?? `Unknown (${rule.id})`;
    return `${KINDS[rule.kind]}: ${name}${rule.kind === "stationLevel" ? ` ${rule.level}` : ""}`;
}

// What the player can pick for a kind of include: A→Z, station levels by level.
export function ruleOptions(
    kind: CategoryRule["kind"],
    quests: FirQuest[],
    stations: FirStation[],
    handbook: HandbookCategory[],
): { rule: CategoryRule; text: string }[] {
    const names = ruleNames(quests, stations, handbook);
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    let rules: CategoryRule[];
    if (kind === "stationLevel") {
        rules = [...stations].sort(byName).flatMap((s) =>
            s.levels
                .map((l) => l.level)
                .sort((a, b) => a - b)
                .map((level): CategoryRule => ({ kind: "stationLevel", id: s.id, level })),
        );
    } else {
        const map = names[kind];
        rules = [...map.entries()]
            .map(([id, name]) => ({ id, name }))
            .sort(byName)
            .map(({ id }) => ({ kind, id }));
    }
    return rules.map((rule) => ({ rule, text: ruleText(rule, names) }));
}
