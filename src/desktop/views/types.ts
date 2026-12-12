import type { QuestFilter } from "../quests/quest-list";

export type QuestGroupBy = "map" | "trader" | "group" | "none";
export type QuestView = {
    groupBy: QuestGroupBy;
    state: QuestFilter;
    map: string; // "all", "any" (quests without a map) or a map key
    trader: string; // "all" or a trader id
    group: string; // "all", "none" (quests without a group) or a group id
    trackedOnly: boolean;
    firOnly: boolean;
    collapsed: string[]; // section keys
};

export type FirGroupBy = "category" | "custom" | "none";
export type FirView = { groupBy: FirGroupBy; collapsed: string[] };

export type MapView = { panelOpen: boolean; collapsed: string[] }; // collapsed: panel section keys

export type Views = { quests: QuestView; fir: FirView; map: MapView };
export const defaultViews: Views = {
    quests: {
        groupBy: "map",
        state: "active",
        map: "all",
        trader: "all",
        group: "all",
        trackedOnly: false,
        firOnly: false,
        collapsed: [],
    },
    fir: { groupBy: "category", collapsed: [] },
    map: { panelOpen: true, collapsed: [] },
};
