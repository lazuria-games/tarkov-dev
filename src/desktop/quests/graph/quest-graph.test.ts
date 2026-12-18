import { expect, test } from "@rstest/core";

import { buildQuestGraph } from "./quest-graph";
import type { GateNode, GraphQuest } from "./types";

const PRAPOR = "54cb50c76803fa8b248b4571";
const SKIER = "58330581ace78e27b8b10cee";
const FENCE = "579dc571d53a0658a154fbec";
const SKIER_LL2 = "6a5a111de1f417ac80a163e5";

const quest = (id: string, extra: Partial<GraphQuest> = {}): GraphQuest => ({
    id,
    name: `Quest ${id}`,
    factionName: "Any",
    trader: { id: PRAPOR, name: "Prapor" },
    taskRequirements: [],
    ...extra,
});
const needing = (status: string[]) => [{ task: { id: "a" }, status }];
const linkKind = (status: string[]) =>
    buildQuestGraph([quest("a"), quest("b", { taskRequirements: needing(status) })], "USEC").links[0]?.kind;

test("links say what they ask for", () => {
    expect(linkKind(["complete"])).toBe("complete");
    expect(linkKind(["active"])).toBe("accept");
    expect(linkKind(["active", "complete"])).toBe("complete");
    expect(linkKind(["complete", "failed"])).toBe("complete");
    expect(linkKind(["failed"])).toBe("fail");
});

test("quests of the other faction stay out, with their links", () => {
    const quests = [
        quest("a"),
        quest("bear", { factionName: "BEAR" }),
        quest("usec", { factionName: "USEC", taskRequirements: needing(["complete"]) }),
        quest("after-bear", { taskRequirements: [{ task: { id: "bear" }, status: ["complete"] }] }),
    ];
    const graph = buildQuestGraph(quests, "USEC");
    expect(graph.nodes.map((n) => n.id)).toEqual(["a", "usec", "after-bear"]);
    expect(graph.links).toEqual([{ from: "a", to: "usec", kind: "complete" }]);
});

test("a task required twice gives one link", () => {
    const twice = [...needing(["active"]), ...needing(["complete"])];
    const graph = buildQuestGraph([quest("a"), quest("b", { taskRequirements: twice })], "USEC");
    expect(graph.links).toEqual([{ from: "a", to: "b", kind: "complete" }]);
});

const counter = (value: number, variableId = SKIER_LL2) => [{ type: "globalVariable", variableId, value }];
const skier = { id: SKIER, name: "Skier" };

test("one gate per counter and number", () => {
    const graph = buildQuestGraph(
        [
            quest("a", { trader: skier, otherRequirements: counter(3) }),
            quest("b", { trader: skier, otherRequirements: counter(3) }),
            quest("c", { trader: skier, otherRequirements: counter(5) }),
        ],
        "USEC",
    );
    const gates = graph.nodes.filter((n): n is GateNode => n.kind === "gate");
    expect(gates.map((g) => g.id)).toEqual([`gate:${SKIER_LL2}:3`, `gate:${SKIER_LL2}:5`]);
    expect(gates[0]).toMatchObject({
        traderId: SKIER,
        label: "3 quests · LL2",
        title: "Complete 3 quests for Skier at loyalty level 2",
        level: 2,
        count: 3,
    });
    expect(graph.links.filter((l) => l.kind === "gate")).toEqual([
        { from: gates[0]!.id, to: "a", kind: "gate" },
        { from: gates[0]!.id, to: "b", kind: "gate" },
        { from: gates[1]!.id, to: "c", kind: "gate" },
    ]);
});

test("gate names with one quest and without a known counter", () => {
    const graph = buildQuestGraph(
        [
            quest("a", { trader: skier, otherRequirements: counter(1) }),
            quest("b", { trader: skier, otherRequirements: counter(4, "unknown-counter") }),
            quest("c", {
                otherRequirements: [
                    { type: "globalVariable", value: 2 },
                    { type: "globalVariable", variableId: "x" },
                ],
            }),
        ],
        "USEC",
    );
    const gates = graph.nodes.filter((n): n is GateNode => n.kind === "gate");
    expect(gates.map((g) => [g.label, g.title, g.level])).toEqual([
        ["1 quest · LL2", "Complete 1 quest for Skier at loyalty level 2", 2],
        ["4 quests", "Complete 4 quests for Skier", null],
    ]);
});

test("what has no line is listed", () => {
    const graph = buildQuestGraph(
        [
            quest("a", { trader: skier }),
            quest("b", {
                minPlayerLevel: 15,
                traderRequirements: [
                    { trader: { id: SKIER }, requirementType: "level", value: 2 },
                    { trader: { id: FENCE }, requirementType: "reputation", value: 3 },
                ],
                otherRequirements: [{ type: "dialogue", traders: [SKIER] }],
            }),
            quest("c", { minPlayerLevel: 1 }),
            quest("d", { minPlayerLevel: 0, otherRequirements: [{ type: "dialogue", traders: ["nobody"] }] }),
        ],
        "USEC",
    );
    const needs = (id: string) => graph.nodes.find((n) => n.id === id && n.kind === "quest");
    expect(needs("b")).toMatchObject({
        needs: ["Player level 15", "Skier loyalty level 2", "a trader reputation 3", "Talk to Skier"],
    });
    expect(needs("c")).toMatchObject({ needs: [] });
    expect(needs("d")).toMatchObject({ needs: ["Talk to a trader"] });
});

test("bands follow the game's order, unknown traders last", () => {
    const graph = buildQuestGraph(
        [
            quest("z", { trader: { id: "t-z", name: "Zed" } }),
            quest("m", { trader: { id: "t-m" } }),
            quest("k", { trader: { id: "t-a", name: "Ann" } }),
            quest("s", { trader: skier }),
            quest("p"),
        ],
        "USEC",
    );
    expect(graph.lanes.map((l) => l.name)).toEqual(["Prapor", "Skier", "Ann", "Unknown trader", "Zed"]);
    expect(graph.lanes[0]!.color).toBe("#d0643f");
    expect(graph.lanes[2]!.color).toBe("#888888");
});
