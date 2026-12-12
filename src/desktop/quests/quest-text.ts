import type { LabelNoun } from "../labels/LabelChips";
import type { QuestState } from "../tracker/types";

export const STATE_LABELS: Record<QuestState, string> = {
    locked: "Locked",
    available: "Available",
    accepted: "Accepted",
    readyToTurnIn: "Ready to turn in",
    turnedIn: "Turned in",
    failed: "Failed",
};

// Module-level so memoized components see the same objects on every render.
export const GROUP_NOUN: LabelNoun = { one: "group", many: "groups" };
export const QUEST_NOUN: LabelNoun = { one: "quest", many: "quests" };
