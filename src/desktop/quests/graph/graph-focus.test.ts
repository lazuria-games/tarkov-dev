import { expect, test } from "@rstest/core";

import { BOX } from "./graph-layout";
import { cameraFor, litNodes, nearNodes } from "./graph-focus";
import type { GraphLink, GraphNode, QuestGraph } from "./types";

const q = (id: string): GraphNode => ({ kind: "quest", id, traderId: "t", name: id, needs: [] });
const gate: GraphNode = { kind: "gate", id: "g", traderId: "t", label: "2 quests", title: "", level: null, count: 2 };
const link = (from: string, to: string, kind: GraphLink["kind"] = "complete"): GraphLink => ({ from, to, kind });

// g -> c; a -> b -> c -> d -> e; b -> x (a side branch); other stands alone.
const graph: QuestGraph = {
    lanes: [],
    nodes: [q("a"), q("b"), q("c"), q("d"), q("e"), q("x"), q("other"), gate],
    links: [link("a", "b"), link("b", "c"), link("c", "d"), link("d", "e"), link("b", "x"), link("g", "c", "gate")],
};

test("a quest lights all before and after it", () => {
    expect([...litNodes(graph, "c")].sort()).toEqual(["a", "b", "c", "d", "e", "g"]);
    expect([...litNodes(graph, "other")]).toEqual(["other"]);
    expect(litNodes(graph, "missing").size).toBe(0);
});

test("a gate lights only what it opens", () => {
    expect([...litNodes(graph, "g")].sort()).toEqual(["c", "g"]);
});

test("two steps each way", () => {
    expect([...nearNodes(graph, "c", 2)].sort()).toEqual(["a", "b", "c", "d", "e", "g"]);
    expect([...nearNodes(graph, "c", 1)].sort()).toEqual(["b", "c", "d", "g"]);
    expect([...nearNodes(graph, "c", 0)]).toEqual(["c"]);
    expect(nearNodes(graph, "missing", 2).size).toBe(0);
});

test("a circle hides nothing of what a quest leads to or needs", () => {
    // a -> b -> c -> a, c -> d, e -> b.
    const circle: QuestGraph = {
        lanes: [],
        nodes: [q("a"), q("b"), q("c"), q("d"), q("e"), q("other")],
        links: [link("a", "b"), link("b", "c"), link("c", "a"), link("c", "d"), link("e", "b")],
    };
    expect([...litNodes(circle, "a")].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect([...nearNodes(circle, "a", 3)].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect([...nearNodes(circle, "a", 1)].sort()).toEqual(["a", "b", "c"]);
});

test("a long chain does not overflow the stack", () => {
    const ids = Array.from({ length: 20000 }, (_, i) => `n${i}`);
    const chain: QuestGraph = {
        lanes: [],
        nodes: ids.map(q),
        links: ids.slice(1).map((id, i) => link(ids[i]!, id)),
    };
    expect(litNodes(chain, "n10000").size).toBe(20000);
});

const view = { width: 1000, height: 400 };

test("the camera fits what is near", () => {
    const points = [
        { x: 100, y: 100 },
        { x: 500, y: 200 },
    ];
    const camera = cameraFor(points, points[0]!, view);
    const width = 400 + BOX.width + 40;
    const height = 100 + BOX.height + 40;
    expect(camera.zoom).toBeCloseTo(Math.min(1, view.width / width, view.height / height));
    expect(camera.center).toEqual({ x: 300, y: 150 });
});

test("the camera never zooms in past 1", () => {
    const camera = cameraFor([{ x: 10, y: 10 }], { x: 10, y: 10 }, view);
    expect(camera).toEqual({ zoom: 1, center: { x: 10, y: 10 } });
});

test("the camera stays readable and centers on the quest", () => {
    const points = [
        { x: 0, y: 0 },
        { x: 5000, y: 3000 },
    ];
    const chosen = { x: 40, y: 60 };
    expect(cameraFor(points, chosen, view)).toEqual({ zoom: 0.7, center: chosen });
});
