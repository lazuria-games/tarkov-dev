import { isPlainObject } from "../tracker/import";
import type { QuestFilter } from "../quests/quest-list";
import {
    defaultViews,
    type FirGroupBy,
    type FirView,
    type MapView,
    type QuestGroupBy,
    type QuestView,
    type Views,
} from "./types";

// Records, not lists: adding a value to a type makes these fail to compile until it is listed here.
const QUEST_GROUP_BY: Record<QuestGroupBy, true> = { map: true, trader: true, group: true, none: true };
const FIR_GROUP_BY: Record<FirGroupBy, true> = { category: true, custom: true, none: true };
const QUEST_FILTERS: Record<QuestFilter, true> = {
    all: true,
    active: true,
    locked: true,
    available: true,
    accepted: true,
    readyToTurnIn: true,
    turnedIn: true,
    failed: true,
};

const oneOf = <T extends string>(allowed: Record<T, true>, value: unknown, fallback: T): T =>
    typeof value === "string" && Object.prototype.hasOwnProperty.call(allowed, value) ? (value as T) : fallback;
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
    const map = isPlainObject(root.map) ? root.map : {};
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
    const mapView: MapView = {
        panelOpen: typeof map.panelOpen === "boolean" ? map.panelOpen : defaultViews.map.panelOpen,
        collapsed: strings(map.collapsed),
    };
    return { quests: questView, fir: firView, map: mapView };
}
