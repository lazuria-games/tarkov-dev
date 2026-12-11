import type { QuestStatus, TrackerData, TrackerQuest } from "./types";

// The objectives that get a pin on the map. An objective's own override wins, then its
// quest's override, then the automatic rule: shown while the quest is accepted (or ready to
// turn in) and the objective isn't ticked.
export function shownObjectiveIds(
    quests: TrackerQuest[],
    statuses: Map<string, QuestStatus>,
    data: TrackerData,
): string[] {
    const ticked = new Set(data.ticked);
    const shown: string[] = [];
    for (const quest of quests) {
        const state = statuses.get(quest.id)?.state;
        const questActive = state === "accepted" || state === "readyToTurnIn";
        for (const objective of quest.objectives) {
            const override = data.pinOverrides[objective.id] ?? data.pinOverrides[quest.id];
            const visible = override ? override === "shown" : questActive && !ticked.has(objective.id);
            if (visible) {
                shown.push(objective.id);
            }
        }
    }
    return shown.sort();
}
