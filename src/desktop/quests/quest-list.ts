import type { LabelSet } from "../labels/types";
import type { Faction, QuestState, QuestStatus } from "../tracker/types";
import type { QuestView } from "../views/types";
import type { MapIndex, MapRef } from "./quest-maps";
import { questMaps } from "./quest-maps";

// "active" = accepted or ready to turn in.
export type QuestFilter = "all" | "active" | QuestState;

type ListedQuest = { id: string; name: string; trader: { name?: string }; factionName: string };

const matchesFilter = (filter: QuestFilter, state: QuestState | undefined) =>
    filter === "all" || (filter === "active" ? state === "accepted" || state === "readyToTurnIn" : state === filter);

// Quests of the player's faction that match the filter and search, grouped by trader.
// Traders and quests are sorted A→Z; traders left empty are dropped.
export function questGroups(
    quests: ListedQuest[],
    statuses: Map<string, QuestStatus>,
    options: { filter: QuestFilter; search: string; faction: Faction },
): { trader: string; quests: string[] }[] {
    const search = options.search.trim().toLowerCase();
    const byTrader = new Map<string, ListedQuest[]>();
    for (const quest of quests) {
        if (quest.factionName !== "Any" && quest.factionName !== options.faction) {
            continue;
        }
        if (!matchesFilter(options.filter, statuses.get(quest.id)?.state)) {
            continue;
        }
        if (search && !quest.name.toLowerCase().includes(search)) {
            continue;
        }
        const trader = quest.trader.name ?? "Unknown trader";
        byTrader.set(trader, [...(byTrader.get(trader) ?? []), quest]);
    }
    return [...byTrader.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([trader, list]) => ({
            trader,
            quests: list.sort((a, b) => a.name.localeCompare(b.name)).map((quest) => quest.id),
        }));
}

export type SectionQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { id: string; name?: string };
    map?: { id: string } | null;
    objectives: { type: string; foundInRaid?: boolean; maps?: { id: string }[] }[];
};
export type QuestSection = { key: string; title: string; questIds: string[] };
type FilterOptions = { maps: MapRef[]; traders: { id: string; name: string }[] };

const traderName = (quest: SectionQuest) => quest.trader.name ?? "Unknown trader";
const inFaction = (quest: SectionQuest, faction: Faction) =>
    quest.factionName === "Any" || quest.factionName === faction;

// Maps and traders of the faction's quests, A→Z.
export function questFilterOptions(quests: SectionQuest[], faction: Faction, maps: MapIndex): FilterOptions {
    const mapsByKey = new Map<string, MapRef>();
    const tradersById = new Map<string, string>();
    for (const quest of quests.filter((q) => inFaction(q, faction))) {
        for (const map of questMaps(quest, maps)) {
            mapsByKey.set(map.key, map);
        }
        tradersById.set(quest.trader.id, traderName(quest));
    }
    return {
        maps: [...mapsByKey.values()].sort((a, b) => a.name.localeCompare(b.name)),
        traders: [...tradersById.entries()]
            .map(([id, name]) => ({ id, name }))
            .sort((a, b) => a.name.localeCompare(b.name)),
    };
}

// A filter on a map, trader or group that is gone counts as "all".
export function validQuestView(view: QuestView, options: FilterOptions, groups: LabelSet): QuestView {
    const map = view.map === "all" || view.map === "any" || options.maps.some((m) => m.key === view.map);
    const trader = view.trader === "all" || options.traders.some((t) => t.id === view.trader);
    const group = view.group === "all" || view.group === "none" || groups.labels.some((l) => l.id === view.group);
    return {
        ...view,
        map: map ? view.map : "all",
        trader: trader ? view.trader : "all",
        group: group ? view.group : "all",
    };
}

type SectionInput = {
    statuses: Map<string, QuestStatus>;
    faction: Faction;
    view: QuestView;
    search: string;
    tracked: string[];
    groups: LabelSet;
    maps: MapIndex;
};

// Sections A→Z by title (the "none" one last, empty ones dropped), quests A→Z inside.
export function questSections(quests: SectionQuest[], input: SectionInput): QuestSection[] {
    const { view, groups } = input;
    const search = input.search.trim().toLowerCase();
    const tracked = new Set(input.tracked);
    const groupIds = new Set(groups.labels.map((label) => label.id));
    const groupsOf = (quest: SectionQuest) => (groups.assigned[quest.id] ?? []).filter((id) => groupIds.has(id));

    const shown = quests.filter((quest) => {
        if (!inFaction(quest, input.faction) || !matchesFilter(view.state, input.statuses.get(quest.id)?.state)) {
            return false;
        }
        if (search && !quest.name.toLowerCase().includes(search)) {
            return false;
        }
        if (view.trader !== "all" && quest.trader.id !== view.trader) {
            return false;
        }
        if (view.map !== "all") {
            const keys = questMaps(quest, input.maps).map((map) => map.key);
            if (view.map === "any" ? keys.length > 0 : !keys.includes(view.map)) {
                return false;
            }
        }
        if (view.group !== "all") {
            const own = groupsOf(quest);
            if (view.group === "none" ? own.length > 0 : !own.includes(view.group)) {
                return false;
            }
        }
        if (view.trackedOnly && !tracked.has(quest.id)) {
            return false;
        }
        return !view.firOnly || quest.objectives.some((o) => o.type === "giveItem" && o.foundInRaid);
    });

    const sections = new Map<string, { title: string; last: boolean; quests: SectionQuest[] }>();
    const add = (key: string, title: string, quest: SectionQuest, last = false) => {
        const section = sections.get(key) ?? { title, last, quests: [] };
        section.quests.push(quest);
        sections.set(key, section);
    };
    for (const quest of shown) {
        if (view.groupBy === "map") {
            const maps = questMaps(quest, input.maps).filter((map) => view.map === "all" || view.map === map.key);
            if (maps.length === 0 && (view.map === "all" || view.map === "any")) {
                add("map:any", "Any map", quest, true);
            }
            for (const map of maps) {
                add(`map:${map.key}`, map.name, quest);
            }
        } else if (view.groupBy === "trader") {
            add(`trader:${quest.trader.id}`, traderName(quest), quest);
        } else if (view.groupBy === "group") {
            const own = groupsOf(quest).filter((id) => view.group === "all" || view.group === id);
            if (own.length === 0 && (view.group === "all" || view.group === "none")) {
                add("group:none", "No group", quest, true);
            }
            for (const id of own) {
                add(`group:${id}`, groups.labels.find((label) => label.id === id)?.name ?? id, quest);
            }
        } else {
            add("all", "All quests", quest);
        }
    }

    const ordered = [...sections.entries()]
        .sort(([, a], [, b]) => Number(a.last) - Number(b.last) || a.title.localeCompare(b.title))
        .map(([key, section]) => toSection(key, section.title, section.quests));
    const trackedQuests = view.trackedOnly ? [] : shown.filter((quest) => tracked.has(quest.id));
    return trackedQuests.length > 0 ? [toSection("tracked", "★ Tracked", trackedQuests), ...ordered] : ordered;
}

const toSection = (key: string, title: string, quests: SectionQuest[]): QuestSection => ({
    key,
    title,
    questIds: [...quests].sort((a, b) => a.name.localeCompare(b.name)).map((quest) => quest.id),
});
