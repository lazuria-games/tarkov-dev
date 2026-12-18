import { expect, test } from "@rstest/core";
import { renderHook } from "@testing-library/react";

import { useQuestGraph } from "./use-quest-graph";
import type { GraphQuest } from "./types";

const quests = (): GraphQuest[] => [
    {
        id: "a",
        name: "A",
        factionName: "Any",
        trader: { id: "t", name: "T" },
        taskRequirements: [],
    },
    {
        id: "b",
        name: "B",
        factionName: "BEAR",
        trader: { id: "t", name: "T" },
        taskRequirements: [{ task: { id: "a" }, status: ["complete"] }],
    },
];

test("the same quests give the same graph object", () => {
    const { result, rerender } = renderHook((props) => useQuestGraph(props.quests, "BEAR"), {
        initialProps: { quests: quests() },
    });
    const first = result.current;
    rerender({ quests: quests() });
    expect(result.current.graph).toBe(first.graph);
    expect(result.current.layout).toBe(first.layout);
});

test("another faction gives another", () => {
    const { result, rerender } = renderHook((props) => useQuestGraph(quests(), props.faction), {
        initialProps: { faction: "BEAR" as "BEAR" | "USEC" },
    });
    const first = result.current;
    rerender({ faction: "USEC" });
    expect(result.current.graph).not.toBe(first.graph);
    expect(result.current.graph.nodes).toHaveLength(1);
});
