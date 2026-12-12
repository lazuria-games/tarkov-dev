import type { QuestStatus, TrackerData, TrackerQuest } from "./types";

// The objectives that get a pin on the map, in this order: the objective's own override; a ticked
// objective is not shown (so a quest set to "Show" shows only its unticked objectives); the
// quest's override; the automatic rule: shown while the quest is accepted (or ready to turn in).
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
            const own = data.pinOverrides[objective.id];
            let visible: boolean;
            if (own) {
                visible = own === "shown";
            } else if (ticked.has(objective.id)) {
                visible = false;
            } else {
                const override = data.pinOverrides[quest.id];
                visible = override ? override === "shown" : questActive;
            }
            if (visible) {
                shown.push(objective.id);
            }
        }
    }
    return shown.sort();
}
