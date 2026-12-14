import type { GateNode, GraphLayout, GraphNode, Point, QuestGraph } from "./types";

export const BOX = { width: 196, height: 44, gateWidth: 120, gateHeight: 38 };

const STEP_ACROSS = 220;
const STEP_DOWN = 58;
const COLUMN_GAP = 30;
const BAND_GAP = 70;
const MAX_STACK = 4;

type Edge = [from: number, to: number];

// A trader's gates by loyalty level (unknown last), then by number.
function gateOrder(nodes: GraphNode[]): Edge[] {
    const byTrader = new Map<string, { gate: GateNode; index: number }[]>();
    nodes.forEach((node, index) => {
        if (node.kind !== "gate") return;
        const list = byTrader.get(node.traderId) ?? [];
        list.push({ gate: node, index });
        byTrader.set(node.traderId, list);
    });
    const edges: Edge[] = [];
    for (const list of byTrader.values()) {
        list.sort(
            (a, b) =>
                (a.gate.level ?? Infinity) - (b.gate.level ?? Infinity) ||
                a.gate.count - b.gate.count ||
                (a.gate.id < b.gate.id ? -1 : 1),
        );
        for (let i = 1; i < list.length; i++) edges.push([list[i - 1]!.index, list[i]!.index]);
    }
    return edges;
}

// The columns: 0, or one more than the furthest column of what a node needs. A depth-first walk
// with its own stack (a chain of quests can be long) leaves out each edge that points back into
// the walk, which is what closes a circle; what is left has an order.
function columnsOf(count: number, edges: Edge[]): number[] {
    const out: number[][] = Array.from({ length: count }, () => []);
    for (const [from, to] of edges) out[from]!.push(to);
    const state = new Uint8Array(count); // 0 new, 1 on the walk, 2 done
    const next = new Array<number>(count).fill(0);
    const kept: number[][] = Array.from({ length: count }, () => []);
    const finished: number[] = [];
    for (let start = 0; start < count; start++) {
        if (state[start]) continue;
        const stack = [start];
        state[start] = 1;
        while (stack.length > 0) {
            const node = stack[stack.length - 1]!;
            const to = out[node]![next[node]!++];
            if (to === undefined) {
                state[node] = 2;
                finished.push(node);
                stack.pop();
            } else if (state[to] !== 1) {
                kept[node]!.push(to);
                if (state[to] === 0) {
                    state[to] = 1;
                    stack.push(to);
                }
            }
        }
    }
    const column = new Array<number>(count).fill(0);
    for (let i = finished.length - 1; i >= 0; i--) {
        const node = finished[i]!;
        for (const to of kept[node]!) column[to] = Math.max(column[to]!, column[node]! + 1);
    }
    return column;
}

type Placed = { sub: number; row: number };
type BandPlan = { traderId: string; columns: Map<number, number>; rows: number; placed: Map<number, Placed> };

// One band: each column's nodes in order, cut into sub-columns of equal size when over 4.
function planBand(
    traderId: string,
    members: number[],
    column: number[],
    needs: number[][],
    leads: number[],
    ids: string[],
): BandPlan {
    const byColumn = new Map<number, number[]>();
    for (const index of members) {
        const list = byColumn.get(column[index]!) ?? [];
        list.push(index);
        byColumn.set(column[index]!, list);
    }
    const plan: BandPlan = { traderId, columns: new Map(), rows: 1, placed: new Map() };
    for (const col of [...byColumn.keys()].sort((a, b) => a - b)) {
        const rowOf = (index: number) => {
            const rows = needs[index]!.map((from) => plan.placed.get(from)?.row).filter((r) => r !== undefined);
            return rows.length === 0 ? Infinity : rows.reduce((sum, r) => sum + r, 0) / rows.length;
        };
        const keys = new Map(byColumn.get(col)!.map((index) => [index, rowOf(index)]));
        const sorted = [...keys.keys()].sort((a, b) => {
            const [ra, rb] = [keys.get(a)!, keys.get(b)!];
            if (ra !== rb) return ra === Infinity ? 1 : rb === Infinity ? -1 : ra - rb;
            return leads[b]! - leads[a]! || (ids[a]! < ids[b]! ? -1 : 1);
        });
        const subs = Math.ceil(sorted.length / MAX_STACK);
        const size = Math.ceil(sorted.length / subs);
        sorted.forEach((index, i) => plan.placed.set(index, { sub: Math.floor(i / size), row: i % size }));
        plan.columns.set(col, subs);
        plan.rows = Math.max(plan.rows, size);
    }
    return plan;
}

export function layoutGraph(graph: QuestGraph): GraphLayout {
    const { nodes } = graph;
    const indexOf = new Map(nodes.map((node, i) => [node.id, i]));
    const edges: Edge[] = [];
    const needs: number[][] = nodes.map(() => []);
    const leads = nodes.map(() => 0);
    for (const link of graph.links) {
        const from = indexOf.get(link.from);
        const to = indexOf.get(link.to);
        if (from === undefined || to === undefined) continue;
        edges.push([from, to]);
        needs[to]!.push(from);
        leads[from]!++;
    }
    edges.push(...gateOrder(nodes));
    const column = columnsOf(nodes.length, edges);

    const traderIds = [...new Set([...graph.lanes.map((lane) => lane.traderId), ...nodes.map((n) => n.traderId)])];
    const ids = nodes.map((node) => node.id);
    const plans = traderIds
        .map((traderId) => {
            const members = nodes.flatMap((node, i) => (node.traderId === traderId ? [i] : []));
            return members.length === 0 ? null : planBand(traderId, members, column, needs, leads, ids);
        })
        .filter((plan) => plan !== null);

    // A column is as wide as its widest band needs.
    const columnCount = column.reduce((most, c) => Math.max(most, c + 1), 0);
    const subsIn = new Array<number>(columnCount).fill(1);
    for (const plan of plans) for (const [col, subs] of plan.columns) subsIn[col] = Math.max(subsIn[col]!, subs);
    const left: number[] = [];
    let edge = 0;
    for (const subs of subsIn) {
        left.push(edge);
        edge += subs * STEP_ACROSS + COLUMN_GAP;
    }
    const lastColumn = columnCount - 1;
    const width = columnCount === 0 ? 0 : left[lastColumn]! + (subsIn[lastColumn]! - 1) * STEP_ACROSS + BOX.width;

    const positions = new Map<string, Point>();
    const bands: GraphLayout["bands"] = [];
    let top = 0;
    for (const plan of plans) {
        const height = (plan.rows - 1) * STEP_DOWN + BOX.height;
        bands.push({ traderId: plan.traderId, top, height });
        for (const [index, { sub, row }] of plan.placed) {
            positions.set(nodes[index]!.id, {
                x: left[column[index]!]! + sub * STEP_ACROSS + BOX.width / 2,
                y: top + BOX.height / 2 + row * STEP_DOWN,
            });
        }
        top += height + BAND_GAP;
    }
    const last = bands[bands.length - 1];
    return { positions, bands, width, height: last ? last.top + last.height : 0 };
}
