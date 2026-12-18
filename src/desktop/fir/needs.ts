import type { Faction, QuestStatus } from "../tracker/types";
import type { FirData, FirItem, FirQuest, FirRow, FirSource, FirStation } from "./types";

// RUB, EUR and USD: never listed.
export const MONEY_IDS: string[] = ["5449016a4bdc2d6f028b456f", "569668774bdc2da2298b4568", "5696686a4bdc2da3298b456a"];

type Objective = FirQuest["objectives"][number];

type Need = {
    itemIds: string[];
    objectiveId: string; // for the any-of row key
    fir: boolean;
    source: Omit<FirSource, "owned">;
};

export function clampOwned(value: unknown, need: number): number {
    const n = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(Math.floor(n), need));
}

function conditionsText(objective: Objective): string[] {
    const out: string[] = [];
    if ((objective.dogTagLevel ?? 0) > 0) out.push(`dog tag level ≥ ${objective.dogTagLevel}`);
    if ((objective.minDurability ?? 0) > 0) out.push(`durability ≥ ${objective.minDurability}%`);
    const max = objective.maxDurability ?? 0;
    if (max > 0 && max < 100) out.push(`durability ≤ ${max}%`);
    return out;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

function questNeeds(
    quests: FirQuest[],
    statuses: Map<string, QuestStatus>,
    faction: Faction,
    ignored: string[],
): Need[] {
    const out: Need[] = [];
    for (const quest of [...quests].sort(byName)) {
        if (quest.factionName !== "Any" && quest.factionName !== faction) continue;
        if (ignored.includes(quest.id)) continue;
        const traderName = quest.trader.name ?? "Unknown trader";
        const state = statuses.get(quest.id)?.state;
        if (state === "turnedIn" || state === "failed") continue;
        for (const objective of quest.objectives) {
            if (objective.type !== "giveItem") continue;
            const itemIds = (objective.items ?? []).map((i) => i.id).filter((id) => !MONEY_IDS.includes(id));
            if (itemIds.length === 0) continue;
            out.push({
                itemIds,
                objectiveId: objective.id,
                fir: objective.foundInRaid === true,
                source: {
                    id: objective.id,
                    kind: "quest",
                    label: `${quest.name} (${traderName})`,
                    need: objective.count ?? 1,
                    conditions: conditionsText(objective),
                    origin: {
                        kind: "quest",
                        questId: quest.id,
                        questName: quest.name,
                        traderId: quest.trader.id ?? "",
                        traderName,
                    },
                },
            });
        }
    }
    return out;
}

function hideoutNeeds(stations: FirStation[], built: FirData["built"]): Need[] {
    const out: Need[] = [];
    for (const station of [...stations].sort(byName)) {
        const builtLevel = built[station.id] ?? 0;
        for (const level of [...station.levels].sort((a, b) => a.level - b.level)) {
            if (level.level <= builtLevel) continue;
            for (const request of level.itemRequirements) {
                if (MONEY_IDS.includes(request.item.id)) continue;
                out.push({
                    itemIds: [request.item.id],
                    objectiveId: request.id,
                    fir: request.attributes.some((a) => a.name === "foundInRaid" && a.value === true),
                    source: {
                        id: request.id,
                        kind: "hideout",
                        label: `${station.name} level ${level.level}`,
                        need: request.count,
                        conditions: [],
                        origin: {
                            kind: "hideout",
                            stationId: station.id,
                            stationName: station.name,
                            level: level.level,
                        },
                    },
                });
            }
        }
    }
    return out;
}

function anyOfName(names: string[]): string {
    return `Any of: ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""}`;
}

export function firRows(
    input: {
        quests: FirQuest[];
        stations: FirStation[];
        items: FirItem[];
        statuses: Map<string, QuestStatus>;
        faction: Faction;
        // Only these, so a change to the player's categories doesn't rebuild the rows.
        fir: Pick<FirData, "built" | "owned" | "showNonFir" | "ignoredQuests">;
    },
    search = "",
): FirRow[] {
    const { quests, stations, items, statuses, faction, fir } = input;
    const itemsById = new Map(items.map((i) => [i.id, i]));
    const itemName = (id: string) => itemsById.get(id)?.name ?? id;

    type Group = {
        key: string;
        kind: FirRow["kind"];
        fir: boolean;
        name: string;
        iconLink: string | null;
        itemIds: string[];
        sources: FirSource[];
    };
    const groups = new Map<string, Group>();

    const needs = [...questNeeds(quests, statuses, faction, fir.ignoredQuests), ...hideoutNeeds(stations, fir.built)];
    for (const need of needs) {
        if (!need.fir && !fir.showNonFir) continue;
        const single = need.itemIds.length === 1;
        const key = single ? `${need.fir ? "item" : "nonFir"}:${need.itemIds[0]}` : `anyOf:${need.objectiveId}`;
        let group = groups.get(key);
        if (!group) {
            group = {
                key,
                kind: single ? "item" : "anyOf",
                fir: need.fir,
                name: single ? itemName(need.itemIds[0]) : anyOfName(need.itemIds.map(itemName)),
                iconLink: single ? (itemsById.get(need.itemIds[0])?.iconLink ?? null) : null,
                itemIds: need.itemIds,
                sources: [],
            };
            groups.set(key, group);
        }
        group.sources.push({ ...need.source, owned: clampOwned(fir.owned[need.source.id], need.source.need) });
    }

    const q = search.trim().toLowerCase();
    const matches = (group: Group) =>
        !q ||
        group.name.toLowerCase().includes(q) ||
        group.itemIds.some((id) => (itemsById.get(id)?.shortName ?? "").toLowerCase().includes(q)) ||
        group.sources.some((s) => s.label.toLowerCase().includes(q));

    const result: FirRow[] = [];
    for (const group of groups.values()) {
        if (!matches(group)) continue;
        result.push({
            key: group.key,
            kind: group.kind,
            fir: group.fir,
            name: group.name,
            iconLink: group.iconLink,
            need: group.sources.reduce((sum, s) => sum + s.need, 0),
            have: group.sources.reduce((sum, s) => sum + s.owned, 0),
            sources: group.sources,
            itemIds: group.itemIds,
        });
    }
    const open = (r: FirRow) => (r.have < r.need ? 0 : 1);
    return result.sort((a, b) => open(a) - open(b) || byName(a, b));
}
