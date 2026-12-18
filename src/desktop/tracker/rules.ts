import type { QuestStatus, QuestState, TrackerData, TrackerQuest } from "./types";

type Direct = { state: QuestState | "notStarted"; source: "log" | "manual"; at: number };

// A requirement that only turning the quest in satisfies. "complete or active" (accepting is
// enough) and "complete or failed" say nothing about a turn-in, so they don't cascade.
const mustComplete = (status: string[]) =>
    status.includes("complete") && !status.includes("active") && !status.includes("failed");

// Works out every quest's state and where it came from. See the Stage 2 plan for the order:
// direct (log or manual, latest wins), cascade, failed, ready, then available or locked.
export function questStatuses(
    quests: TrackerQuest[],
    data: TrackerData,
): { statuses: Map<string, QuestStatus>; unknownEventCount: number } {
    const byId = new Map(quests.map((quest) => [quest.id, quest]));
    const forFaction = (quest: TrackerQuest) => quest.factionName === "Any" || quest.factionName === data.faction;

    // 1. Direct states: the latest log event or manual mark; a tie goes to the manual mark.
    const direct = new Map<string, Direct>();
    let unknownEventCount = 0;
    for (const event of data.events) {
        if (!byId.has(event.taskId)) {
            unknownEventCount++;
            continue;
        }
        const previous = direct.get(event.taskId);
        if (!previous || event.at >= previous.at) {
            const state = event.type === "questAccepted" ? "accepted" : "turnedIn";
            direct.set(event.taskId, { state, source: "log", at: event.at });
        }
    }
    for (const [questId, mark] of Object.entries(data.marks)) {
        const previous = direct.get(questId);
        if (byId.has(questId) && (!previous || mark.at >= previous.at)) {
            direct.set(questId, { state: mark.state, source: "manual", at: mark.at });
        }
    }

    const statuses = new Map<string, QuestStatus>();
    for (const [questId, entry] of direct) {
        if (entry.state !== "notStarted") {
            statuses.set(questId, { state: entry.state, source: entry.source });
        }
    }

    // 2. Cascade: accepting or turning in a quest means its "must complete" prerequisites were
    // turned in. Imported done quests count as turned in. Never overrides a direct state.
    const stack: string[] = [];
    for (const [questId, entry] of direct) {
        if (entry.state === "accepted" || entry.state === "turnedIn") {
            stack.push(questId);
        }
    }
    for (const questId of data.imported?.done ?? []) {
        const quest = byId.get(questId);
        if (quest && !direct.has(questId) && forFaction(quest) && !statuses.has(questId)) {
            statuses.set(questId, { state: "turnedIn", source: "inferred" });
            stack.push(questId);
        }
    }
    const visited = new Set<string>();
    while (stack.length > 0) {
        const questId = stack.pop() as string;
        if (visited.has(questId)) {
            continue;
        }
        visited.add(questId);
        for (const requirement of byId.get(questId)?.taskRequirements ?? []) {
            const required = byId.get(requirement.task.id);
            if (!required || !mustComplete(requirement.status) || !forFaction(required)) {
                continue;
            }
            if (!direct.has(required.id) && !statuses.has(required.id)) {
                statuses.set(required.id, { state: "turnedIn", source: "inferred" });
            }
            stack.push(required.id);
        }
    }

    // 3. Failed: a quest whose fail condition is another quest being turned in.
    const isTurnedIn = (questId: string) => statuses.get(questId)?.state === "turnedIn";
    for (const quest of quests) {
        if (direct.has(quest.id) || statuses.has(quest.id)) {
            continue;
        }
        const fails = quest.failConditions.some(
            (condition) =>
                condition.type === "taskStatus" &&
                condition.task !== undefined &&
                (condition.status ?? []).includes("complete") &&
                isTurnedIn(condition.task),
        );
        if (fails) {
            statuses.set(quest.id, { state: "failed", source: "inferred" });
        }
    }

    // 4. Ready to turn in: accepted, with every non-optional objective ticked.
    const ticked = new Set(data.ticked);
    for (const quest of quests) {
        const current = statuses.get(quest.id);
        if (current?.state === "accepted" && quest.objectives.every((o) => o.optional || ticked.has(o.id))) {
            statuses.set(quest.id, { state: "readyToTurnIn", source: current.source });
        }
    }

    // 5. The rest: available when every requirement is met, otherwise locked.
    const holds = (questId: string, status: string) => {
        const state = statuses.get(questId)?.state;
        switch (status) {
            case "complete":
                return state === "turnedIn";
            case "active":
                return state === "accepted" || state === "readyToTurnIn" || state === "turnedIn";
            case "failed":
                return state === "failed";
            default:
                return false;
        }
    };
    const resolved = new Set(statuses.keys());
    for (const quest of quests) {
        if (resolved.has(quest.id)) {
            continue;
        }
        const source = direct.get(quest.id)?.source === "manual" ? "manual" : "inferred";
        const met =
            forFaction(quest) &&
            quest.taskRequirements.every((requirement) => {
                const required = byId.get(requirement.task.id);
                return (
                    !required ||
                    !forFaction(required) ||
                    requirement.status.some((status) => holds(required.id, status))
                );
            });
        statuses.set(quest.id, { state: met ? "available" : "locked", source });
    }

    return { statuses, unknownEventCount };
}
