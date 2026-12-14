import { expect, test } from "@rstest/core";

import { BOX, layoutGraph } from "./graph-layout";
import type { GateNode, GraphLink, GraphNode, QuestGraph } from "./types";

const q = (id: string, traderId = "t1"): GraphNode => ({ kind: "quest", id, traderId, name: id, needs: [] });
const gateNode = (id: string, traderId: string, level: number | null, count: number): GateNode => ({
    kind: "gate",
    id,
    traderId,
    label: "",
    title: "",
    level,
    count,
});
const link = (from: string, to: string): GraphLink => ({ from, to, kind: "complete" });
const lanes = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ traderId: `t${i + 1}`, name: `T${i + 1}`, color: "#fff" }));

const size = (node: GraphNode) =>
    node.kind === "gate" ? { w: BOX.gateWidth, h: BOX.gateHeight } : { w: BOX.width, h: BOX.height };

test("a quest is to the right of all it needs", () => {
    const graph: QuestGraph = {
        lanes: lanes(2),
        nodes: [q("a"), q("b", "t2"), q("c"), q("d", "t2")],
        links: [link("a", "b"), link("b", "c"), link("a", "c"), link("c", "d")],
    };
    const { positions } = layoutGraph(graph);
    for (const l of graph.links) {
        expect(positions.get(l.to)!.x).toBeGreaterThanOrEqual(positions.get(l.from)!.x + BOX.width);
    }
});

// A small deterministic generator, so that a failure can be repeated.
const random = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

test("nothing overlaps", () => {
    const next = random(7);
    const traders = 11;
    const nodes: GraphNode[] = Array.from({ length: 500 }, (_, i) => q(`q${i}`, `t${(i % traders) + 1}`));
    const links: GraphLink[] = [];
    for (let i = 1; i < 500; i++) {
        // Some quests need nothing, so that columns are wide and tall.
        if (next() < 0.6) links.push(link(`q${Math.floor(next() * i)}`, `q${i}`));
        if (next() < 0.2) links.push(link(`q${Math.floor(next() * i)}`, `q${i}`));
    }
    // Each trader has three gates, in front of quests of their own.
    for (let trader = 0; trader < traders; trader++) {
        for (let level = 1; level <= 3; level++) {
            const gate = gateNode(`g${trader}-${level}`, `t${trader + 1}`, level, level + 1);
            nodes.push(gate);
            for (let n = 0; n < 3; n++) {
                const index = trader + traders * Math.floor(next() * 45);
                if (!links.some((l) => l.from === gate.id && l.to === `q${index}`)) {
                    links.push({ from: gate.id, to: `q${index}`, kind: "gate" });
                }
            }
        }
    }
    const graph: QuestGraph = { lanes: lanes(traders), nodes, links };
    const layout = layoutGraph(graph);
    for (const { from, to } of links) {
        const gap = layout.positions.get(to)!.x - layout.positions.get(from)!.x;
        if (gap < BOX.width) throw new Error(`${to} is not to the right of ${from}`);
    }
    const placed = nodes.map((node) => ({ node, at: layout.positions.get(node.id)! }));
    expect(placed.every((p) => p.at)).toBe(true);

    for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
            const a = placed[i]!;
            const b = placed[j]!;
            const apart = Math.abs(a.at.x - b.at.x) >= BOX.width || Math.abs(a.at.y - b.at.y) >= BOX.height;
            if (!apart) throw new Error(`${a.node.id} and ${b.node.id} overlap`);
        }
    }
    for (const { node, at } of placed) {
        const band = layout.bands.find((b) => b.traderId === node.traderId)!;
        const { h } = size(node);
        expect(at.y - h / 2).toBeGreaterThanOrEqual(band.top);
        expect(at.y + h / 2).toBeLessThanOrEqual(band.top + band.height);
        expect(at.x + BOX.width / 2).toBeLessThanOrEqual(layout.width);
        expect(at.y + h / 2).toBeLessThanOrEqual(layout.height);
    }
    // No more than 4 boxes on top of each other.
    const stacks = new Map<string, number>();
    for (const { at, node } of placed) {
        const key = `${node.traderId}:${at.x}`;
        stacks.set(key, (stacks.get(key) ?? 0) + 1);
    }
    expect(Math.max(...stacks.values())).toBeLessThanOrEqual(4);
    // Bands do not touch.
    for (let i = 1; i < layout.bands.length; i++) {
        const before = layout.bands[i - 1]!;
        expect(layout.bands[i]!.top).toBeGreaterThanOrEqual(before.top + before.height + 70);
    }
});

test("a trader's gates stand in order", () => {
    const graph: QuestGraph = {
        lanes: lanes(1),
        nodes: [
            gateNode("late", "t1", null, 1),
            gateNode("l2-5", "t1", 2, 5),
            gateNode("l1", "t1", 1, 3),
            gateNode("l2-3", "t1", 2, 3),
            q("quest"),
        ],
        links: [],
    };
    const { positions } = layoutGraph(graph);
    const xs = ["l1", "l2-3", "l2-5", "late"].map((id) => positions.get(id)!.x);
    expect(xs[1]).toBeGreaterThan(xs[0]!);
    expect(xs[2]).toBeGreaterThan(xs[1]!);
    expect(xs[3]).toBeGreaterThan(xs[2]!);
    expect(positions.get("quest")!.x).toBe(xs[0]);
});

test("a circle of requirements still gives every quest one place", () => {
    const graph: QuestGraph = {
        lanes: lanes(1),
        nodes: [q("a"), q("b"), q("c"), q("self"), q("d")],
        links: [link("a", "b"), link("b", "c"), link("c", "a"), link("self", "self"), link("c", "d")],
    };
    const { positions } = layoutGraph(graph);
    expect(positions.size).toBe(5);
    expect(new Set([...positions.values()].map((p) => `${p.x},${p.y}`)).size).toBe(5);
    expect(positions.get("d")!.x).toBeGreaterThan(positions.get("c")!.x);
});

test("a gate order that closes a circle with the links does not hang", () => {
    const graph: QuestGraph = {
        lanes: lanes(1),
        nodes: [gateNode("g1", "t1", 1, 1), gateNode("g2", "t1", 2, 1), q("a")],
        links: [link("g2", "a"), link("a", "g1")],
    };
    expect(layoutGraph(graph).positions.size).toBe(3);
});

test("a long chain is laid out without recursion trouble", () => {
    const nodes = Array.from({ length: 20000 }, (_, i) => q(`n${i}`));
    const links = nodes.slice(1).map((n, i) => link(nodes[i]!.id, n.id));
    const { positions } = layoutGraph({ lanes: lanes(1), nodes, links });
    expect(positions.get("n19999")!.x).toBeGreaterThan(positions.get("n0")!.x);
});

test("an empty graph has no size", () => {
    expect(layoutGraph({ lanes: [], nodes: [], links: [] })).toMatchObject({ width: 0, height: 0 });
});
