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

export type GraphView = { open: boolean; height: number }; // of the drawing, in px

// What the graph and the list below it each keep, however the space is shared.
export const MIN_GRAPH_HEIGHT = 160;

export type FirGroupBy = "category" | "custom" | "origin";
export type FirSplit = "category" | "origin"; // how "No category" is split under My category
// hidden: "handbook:<id>", "custom:<label id>" or "custom:none"
export type FirView = { groupBy: FirGroupBy; split: FirSplit; hidden: string[]; collapsed: string[] };

export type MapView = { panelOpen: boolean; collapsed: string[] }; // collapsed: panel section keys

export type Views = { quests: QuestView; graph: GraphView; fir: FirView; map: MapView };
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
    graph: { open: true, height: 400 },
    fir: { groupBy: "category", split: "category", hidden: [], collapsed: [] },
    map: { panelOpen: true, collapsed: [] },
};
