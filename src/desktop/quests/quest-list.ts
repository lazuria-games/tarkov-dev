import type { Faction, QuestState, QuestStatus } from "../tracker/types";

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
