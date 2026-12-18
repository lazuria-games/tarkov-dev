import { BOX } from "./graph-layout";
import type { Point, QuestGraph } from "./types";

export type Camera = { zoom: number; center: Point };

const READABLE_ZOOM = 0.7;
const MARGIN = 20;

type Neighbours = Map<string, string[]>;

function neighbours(graph: QuestGraph) {
    const before: Neighbours = new Map();
    const after: Neighbours = new Map();
    const add = (map: Neighbours, key: string, value: string) => {
        const list = map.get(key);
        if (list) list.push(value);
        else map.set(key, [value]);
    };
    for (const link of graph.links) {
        add(after, link.from, link.to);
        add(before, link.to, link.from);
    }
    return { before, after };
}

// Breadth first with a queue, so that a long chain of quests cannot overflow the stack.
function reach(start: string, next: Neighbours, steps: number, into: Set<string>) {
    let edge = [start];
    for (let step = 0; step < steps && edge.length > 0; step++) {
        const found: string[] = [];
        for (const id of edge) {
            for (const other of next.get(id) ?? []) {
                if (into.has(other)) continue;
                into.add(other);
                found.push(other);
            }
        }
        edge = found;
    }
}

function around(graph: QuestGraph, id: string, steps: number): Set<string> {
    const result = new Set<string>();
    if (!graph.nodes.some((node) => node.id === id)) return result;
    const { before, after } = neighbours(graph);
    // Each way on its own: in a circle of quests, one found backwards still leads on to others.
    const ahead = new Set([id]);
    result.add(id);
    reach(id, before, steps, result);
    reach(id, after, steps, ahead);
    for (const other of ahead) result.add(other);
    return result;
}

// A quest: itself, everything it needs back to the start and everything it leads to. A gate:
// itself and the quests linked to it, not what those lead to.
export function litNodes(graph: QuestGraph, id: string): Set<string> {
    const isGate = graph.nodes.some((node) => node.id === id && node.kind === "gate");
    return around(graph, id, isGate ? 1 : Infinity);
}

export function nearNodes(graph: QuestGraph, id: string, steps: number): Set<string> {
    return around(graph, id, steps);
}

// Fits the points with a box's room around them; when that would be too small to read, reads well
// on the chosen box instead.
export function cameraFor(points: Point[], chosen: Point, view: { width: number; height: number }): Camera {
    const all = points.length > 0 ? points : [chosen];
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    const width = right - left + BOX.width + MARGIN * 2;
    const height = bottom - top + BOX.height + MARGIN * 2;
    const zoom = Math.min(1, view.width / width, view.height / height);
    if (zoom < READABLE_ZOOM) return { zoom: READABLE_ZOOM, center: chosen };
    return { zoom, center: { x: (left + right) / 2, y: (top + bottom) / 2 } };
}
