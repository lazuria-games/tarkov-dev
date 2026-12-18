import type { MapIndex } from "../quests/quest-maps";
import { questMaps } from "../quests/quest-maps";
import { objectivePins, type PinObjective } from "../quests/quest-pins";
import type { PinOverride, QuestStatus, TrackerData } from "../tracker/types";

export type PanelObjective = { id: string; description: string; optional: boolean; hasPin: boolean };
export type MapQuest = {
    id: string;
    name: string;
    active: boolean; // false: listed only because the player shows its pins by hand
    tracked: boolean;
    pins: "shown" | "hidden" | "done" | "none"; // on this very map
    objectives: PanelObjective[]; // of this map (any variant) or of no map, in the quest's order
    elsewhere: number; // the others
};
export type PanelSourceQuest = {
    id: string;
    name: string;
    map?: { id: string } | null;
    objectives: (PinObjective & { description: string; optional: boolean; maps?: { id: string }[] })[];
};

type ListInput = {
    mapId: string;
    maps: MapIndex;
    statuses: Map<string, QuestStatus>;
    data: TrackerData;
    shownObjectiveIds: string[];
};

export function mapQuestList(quests: PanelSourceQuest[], input: ListInput): MapQuest[] {
    const { mapId, maps, data } = input;
    const baseKey = maps.get(mapId)?.key;
    const shown = new Set(input.shownObjectiveIds);
    const ticked = new Set(data.ticked);
    const result: MapQuest[] = [];

    for (const quest of quests) {
        const state = input.statuses.get(quest.id)?.state;
        const active = state === "accepted" || state === "readyToTurnIn";
        const withPin = quest.objectives.filter((o) => objectivePins(o, mapId).length > 0);
        const pins: MapQuest["pins"] =
            withPin.length === 0
                ? "none"
                : withPin.some((o) => shown.has(o.id))
                  ? "shown"
                  : withPin.every((o) => ticked.has(o.id))
                    ? "done"
                    : "hidden";
        const listed = active ? questMaps(quest, maps).some((map) => map.key === baseKey) : pins === "shown";
        if (!listed) {
            continue;
        }
        const here = quest.objectives.filter(
            (o) => !o.maps?.length || o.maps.some((map) => maps.get(map.id)?.key === baseKey),
        );
        result.push({
            id: quest.id,
            name: quest.name,
            active,
            tracked: data.tracked.includes(quest.id),
            pins,
            objectives: here.map((o) => ({
                id: o.id,
                description: o.description,
                optional: o.optional,
                hasPin: withPin.includes(o),
            })),
            elsewhere: quest.objectives.length - here.length,
        });
    }
    return result.sort((a, b) => Number(b.tracked) - Number(a.tracked) || a.name.localeCompare(b.name));
}

export type PinChange = { id: string; value: PinOverride | null };

// What the eye of the list (or of one quest) writes. Only listed quests whose pins are the
// opposite of `show` change, and only where the stored choice would differ.
export function eyeChanges(
    quests: PanelSourceQuest[],
    listed: MapQuest[],
    show: boolean,
    data: Pick<TrackerData, "pinOverrides" | "ticked">,
): PinChange[] {
    const sources = new Map(quests.map((quest) => [quest.id, quest]));
    const ticked = new Set(data.ticked);
    const changes: PinChange[] = [];
    const set = (id: string, value: PinOverride | null) => {
        if ((data.pinOverrides[id] ?? null) !== value) {
            changes.push({ id, value });
        }
    };

    for (const entry of listed) {
        const source = sources.get(entry.id);
        if (!source || entry.pins !== (show ? "hidden" : "shown")) {
            continue;
        }
        if (!show) {
            set(entry.id, entry.active ? "hidden" : null);
            for (const objective of source.objectives) {
                if (data.pinOverrides[objective.id] === "shown") {
                    set(objective.id, null);
                }
            }
            continue;
        }
        set(entry.id, null);
        // Without this, a quest whose every pin was hidden one by one would show nothing.
        const open = entry.objectives.filter((o) => o.hasPin && !ticked.has(o.id));
        if (open.length > 0 && open.every((o) => data.pinOverrides[o.id] === "hidden")) {
            for (const objective of open) {
                set(objective.id, null);
            }
        }
    }
    return changes;
}
