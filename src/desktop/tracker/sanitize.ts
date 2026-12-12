import { sanitizeLabelSet } from "../labels/labels";
import { cleanImported, isPlainObject } from "./import";
import { emptyTrackerData, FACTIONS, MANUAL_STATES, type Faction, type ManualState, type TrackerData } from "./types";
import type { QuestEvent } from "../game-files/types";

const TASK_ID = /^[0-9a-f]{24}$/;
const EVENT_TYPES: QuestEvent["type"][] = ["questAccepted", "questTurnedIn"];

// Reads the tracker part of the progress file. Each field with the wrong shape falls back to
// its default on its own, so one damaged field never loses the rest.
export function sanitizeTrackerData(raw: unknown): TrackerData {
    if (!isPlainObject(raw)) {
        return emptyTrackerData;
    }
    const data: TrackerData = { ...emptyTrackerData, marks: {}, pinOverrides: {} };
    if (FACTIONS.includes(raw.faction as Faction)) {
        data.faction = raw.faction as Faction;
    }
    if (Array.isArray(raw.events)) {
        data.events = raw.events.filter(
            (event): event is QuestEvent =>
                isPlainObject(event) &&
                EVENT_TYPES.includes(event.type as QuestEvent["type"]) &&
                typeof event.taskId === "string" &&
                TASK_ID.test(event.taskId) &&
                typeof event.at === "number",
        );
    }
    if (isPlainObject(raw.marks)) {
        for (const [id, mark] of Object.entries(raw.marks)) {
            if (
                isPlainObject(mark) &&
                MANUAL_STATES.includes(mark.state as ManualState) &&
                typeof mark.at === "number"
            ) {
                data.marks[id] = { state: mark.state as ManualState, at: mark.at };
            }
        }
    }
    if (Array.isArray(raw.ticked)) {
        data.ticked = raw.ticked.filter((id): id is string => typeof id === "string");
    }
    if (isPlainObject(raw.pinOverrides)) {
        for (const [id, value] of Object.entries(raw.pinOverrides)) {
            if (value === "shown" || value === "hidden") {
                data.pinOverrides[id] = value;
            }
        }
    }
    if (isPlainObject(raw.imported)) {
        data.imported = cleanImported({ done: raw.imported.done, owned: raw.imported.owned });
    }
    if (Array.isArray(raw.tracked)) {
        data.tracked = raw.tracked.filter(
            (id, index, all): id is string => typeof id === "string" && all.indexOf(id) === index,
        );
    }
    data.groups = sanitizeLabelSet(raw.groups);
    return data;
}
