import type { QuestEvent } from "../game-files/types";
import { emptyLabelSet, type LabelSet } from "../labels/types";

export type Faction = "USEC" | "BEAR";
export const FACTIONS: Faction[] = ["USEC", "BEAR"];

// A state the player set by hand. "notStarted" undoes an accept or turn-in from the logs.
export type ManualState = "notStarted" | "accepted" | "turnedIn" | "failed";
export const MANUAL_STATES: ManualState[] = ["notStarted", "accepted", "turnedIn", "failed"];

export type QuestState = "locked" | "available" | "accepted" | "readyToTurnIn" | "turnedIn" | "failed";
export type StateSource = "log" | "manual" | "inferred";
export type QuestStatus = { state: QuestState; source: StateSource };

export type PinOverride = "shown" | "hidden";

// What a Quest Viewer export brings in: quests it marked done, and owned counts per delivery
// (kept for the FIR list).
export type ImportedProgress = { done: string[]; owned: Record<string, number> };

export type TrackerData = {
    faction: Faction;
    events: QuestEvent[];
    marks: Record<string, { state: ManualState; at: number }>;
    ticked: string[];
    pinOverrides: Record<string, PinOverride>;
    imported: ImportedProgress | null;
    tracked: string[]; // quest ids the player starred
    groups: LabelSet; // the player's quest groups
};

export const emptyTrackerData: TrackerData = {
    faction: "USEC",
    events: [],
    marks: {},
    ticked: [],
    pinOverrides: {},
    imported: null,
    tracked: [],
    groups: emptyLabelSet,
};

// The fields the tracker reads from the store's quest objects (state.quests.data.tasks).
export type TrackerQuest = {
    id: string;
    factionName: string;
    taskRequirements: { task: { id: string }; status: string[] }[];
    failConditions: { type: string; task?: string; status?: string[] }[];
    objectives: { id: string; optional: boolean }[];
};
