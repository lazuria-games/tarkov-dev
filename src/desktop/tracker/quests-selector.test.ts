import { expect, test } from "@rstest/core";

import { selectQuestsWithActive } from "../../features/quests/index.js";

const rewards = () => ({ skillLevelReward: [] });
const quest = (id: string, objectiveIds: string[]) => ({
    id,
    name: id,
    trader: { id: "trader" },
    factionName: "Any",
    minPlayerLevel: 0,
    objectives: objectiveIds.map((objectiveId) => ({ id: objectiveId, type: "visit", optional: false })),
    taskRequirements: [],
    traderRequirements: [],
    failConditions: [],
    startRewards: rewards(),
    finishRewards: rewards(),
    failureOutcome: rewards(),
});

const websiteState = {
    quests: { data: { tasks: [quest("q1", ["o1", "o2"]), quest("q2", ["o3"])] } },
    traders: { data: [] },
    items: { data: { handbook: {} } },
    settings: {
        gameMode: "pve",
        pve: { completedQuests: [], failedQuests: [], objectivesCompleted: [], useTarkovTracker: false },
    },
};

type Selected = { id: string; active: boolean; objectives: { id: string; complete: boolean }[] }[];
const summary = (quests: Selected) =>
    quests.map((q) => ({ id: q.id, active: q.active, complete: q.objectives.map((o) => o.complete) }));

test("website state is unchanged", () => {
    expect(summary(selectQuestsWithActive(websiteState) as Selected)).toEqual([
        { id: "q1", active: true, complete: [false, false] },
        { id: "q2", active: true, complete: [false] },
    ]);
});

test("tracker pins drive active and complete", () => {
    const state = { ...websiteState, tracker: { shownObjectiveIds: ["o2"] } };
    expect(summary(selectQuestsWithActive(state) as Selected)).toEqual([
        { id: "q1", active: true, complete: [true, false] },
        { id: "q2", active: false, complete: [true] },
    ]);
});
