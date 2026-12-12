import { isPlainObject } from "../tracker/import";
import type { QuestFilter } from "../quests/quest-list";
import { defaultViews, type FirGroupBy, type FirView, type QuestGroupBy, type QuestView, type Views } from "./types";

const QUEST_GROUP_BY: QuestGroupBy[] = ["map", "trader", "group", "none"];
const FIR_GROUP_BY: FirGroupBy[] = ["category", "custom", "none"];
const QUEST_FILTERS: QuestFilter[] = [
    "all",
    "active",
    "locked",
    "available",
    "accepted",
    "readyToTurnIn",
    "turnedIn",
    "failed",
];

const oneOf = <T extends string>(allowed: T[], value: unknown, fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
const nonEmptyString = (value: unknown, fallback: string) =>
    typeof value === "string" && value !== "" ? value : fallback;
const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];

// Reads the views part of the progress file. Each field with the wrong shape falls back to its
// default on its own.
export function sanitizeViews(raw: unknown): Views {
    const root = isPlainObject(raw) ? raw : {};
    const quests = isPlainObject(root.quests) ? root.quests : {};
    const fir = isPlainObject(root.fir) ? root.fir : {};
    const q = defaultViews.quests;
    const questView: QuestView = {
        groupBy: oneOf(QUEST_GROUP_BY, quests.groupBy, q.groupBy),
        state: oneOf(QUEST_FILTERS, quests.state, q.state),
        map: nonEmptyString(quests.map, q.map),
        trader: nonEmptyString(quests.trader, q.trader),
        group: nonEmptyString(quests.group, q.group),
        trackedOnly: typeof quests.trackedOnly === "boolean" ? quests.trackedOnly : q.trackedOnly,
        firOnly: typeof quests.firOnly === "boolean" ? quests.firOnly : q.firOnly,
        collapsed: strings(quests.collapsed),
    };
    const firView: FirView = {
        groupBy: oneOf(FIR_GROUP_BY, fir.groupBy, defaultViews.fir.groupBy),
        collapsed: strings(fir.collapsed),
    };
    return { quests: questView, fir: firView };
}
