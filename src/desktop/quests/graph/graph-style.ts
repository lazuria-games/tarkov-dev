import type { Css, ElementDefinition, StylesheetJson } from "cytoscape";

import { OTHER_TRADER_COLOR, STATE_COLORS } from "./graph-colors";
import { BOX } from "./graph-layout";
import type { GraphLayout, GraphNode, Point, QuestGraph } from "./types";

// A band is this much larger than its boxes, on each side.
export const BAND_PAD = 20;
// Below this zoom the boxes take their bright colors.
export const FAR_ZOOM = 0.4;

// As the rest of the app. cytoscape keeps pictures of the names by the text of their style, so a font
// that arrives later needs another text to be drawn.
const FONT = 'bender, "Segoe UI", sans-serif';
export const LATE_FONT = "bender, sans-serif";

const halfWidth = (node: GraphNode) => (node.kind === "gate" ? BOX.gateWidth : BOX.width) / 2;

// A line leaves a box to the right and reaches the next one from the left, in an S. cytoscape takes
// the two points that bend it as a share of the straight line between the ends and a distance from it.
export function bend(start: Point, end: Point): { weights: number[]; distances: number[] } {
    const across = end.x - start.x;
    const down = end.y - start.y;
    const length = Math.hypot(across, down) || 1;
    // A line that goes back, in a circle of quests, still has to get out of its box.
    const reach = across > 0 ? across / 4 : BOX.height;
    const share = (reach * across) / length ** 2;
    const distance = (reach * down) / length;
    return { weights: [share, 1 - share], distances: [-distance, distance] };
}

// Ids of bands and lines can't be those of a quest (no ":" or ">") or of a gate ("gate:").
export function graphElements(graph: QuestGraph, layout: GraphLayout): ElementDefinition[] {
    const colors = new Map(graph.lanes.map((lane) => [lane.traderId, lane.color]));
    const colorOf = (traderId: string) => colors.get(traderId) ?? OTHER_TRADER_COLOR;
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    const at = (id: string) => layout.positions.get(id) ?? { x: 0, y: 0 };

    const bands = layout.bands.map((band): ElementDefinition => ({
        group: "nodes",
        data: {
            id: `band:${band.traderId}`,
            color: colorOf(band.traderId),
            width: layout.width + 2 * BAND_PAD,
            height: band.height + 2 * BAND_PAD,
        },
        position: { x: layout.width / 2, y: band.top + band.height / 2 },
        classes: "band",
    }));
    const boxes = graph.nodes.map((node): ElementDefinition => ({
        group: "nodes",
        data: {
            id: node.id,
            color: colorOf(node.traderId),
            label: node.kind === "gate" ? node.label : node.name,
        },
        position: { ...at(node.id) },
        pannable: true, // a drag that starts on a box moves the graph too
        classes: node.kind,
    }));
    const lines = graph.links.flatMap((link): ElementDefinition[] => {
        const from = nodes.get(link.from);
        const to = nodes.get(link.to);
        if (!from || !to) return [];
        const start = at(from.id);
        const end = at(to.id);
        const { weights, distances } = bend(
            { x: start.x + halfWidth(from), y: start.y },
            { x: end.x - halfWidth(to), y: end.y },
        );
        return [
            {
                group: "edges",
                data: { id: `${link.from}>${link.to}`, source: link.from, target: link.to, weights, distances },
                classes: link.kind,
            },
        ];
    });
    return [...bands, ...boxes, ...lines];
}

const line = (color: string) => ({ "line-color": color, "target-arrow-color": color });

// Later rules win over earlier ones.
export const GRAPH_STYLE: StylesheetJson = [
    // No grey marks where the mouse is pressed.
    { selector: "core", style: { "active-bg-opacity": 0 } as Css.Core },
    { selector: "node, edge", style: { "overlay-opacity": 0 } },
    {
        selector: ".band",
        style: {
            "shape": "rectangle",
            "width": "data(width)",
            "height": "data(height)",
            "background-color": "data(color)",
            "background-opacity": 0.1,
            "border-width": 0,
            "z-compound-depth": "bottom", // behind the lines too
            "events": "no",
        },
    },
    {
        selector: "node.quest, node.gate",
        style: {
            "border-width": 2,
            "border-color": "data(color)",
            "label": "data(label)",
            "color": "#e6e4dc",
            "font-family": FONT,
            "font-size": 14,
            "min-zoomed-font-size": 7,
            "text-valign": "center",
            "text-halign": "center",
            "text-wrap": "wrap",
        },
    },
    {
        selector: "node.quest",
        style: {
            "shape": "round-rectangle",
            "width": BOX.width,
            "height": BOX.height,
            "text-max-width": `${BOX.width - 16}px`,
        },
    },
    {
        selector: "node.gate",
        style: {
            "shape": "hexagon",
            "width": BOX.gateWidth,
            "height": BOX.gateHeight,
            "border-style": "dashed",
            "background-color": "#1c1c1b",
            "text-max-width": `${BOX.gateWidth - 10}px`,
        },
    },
    ...Object.entries(STATE_COLORS).flatMap(([state, { near, far }]) => [
        { selector: `.${state}`, style: { "background-color": near } },
        { selector: `.${state}.far`, style: { "background-color": far } },
    ]),
    {
        selector: "edge",
        style: {
            "width": 1.5,
            "line-opacity": 0.6,
            "curve-style": "unbundled-bezier",
            "edge-distances": "endpoints" as "node-position", // its types don't know this one
            "source-endpoint": "50% 0%",
            "target-endpoint": "-50% 0%",
            "control-point-weights": "data(weights)",
            "control-point-distances": "data(distances)",
            "target-arrow-shape": "triangle",
            "events": "no", // a click on a line is a click on an empty spot
            ...line("#8f8b7e"),
        },
    },
    { selector: "edge.accept", style: { "line-style": "dotted" } },
    { selector: "edge.fail", style: { "line-style": "dashed", ...line("#d8594a") } },
    { selector: "edge.gate", style: line("#b8963a") },
    { selector: ".dim", style: { opacity: 0.12 } },
    { selector: "edge.lit", style: { "width": 3, "line-opacity": 1, "z-index": 1, ...line("#e8e2c8") } },
    { selector: "edge.fail.lit", style: line("#ff8270") },
    { selector: "edge.gate.lit", style: line("#f0cc66") },
    { selector: ".chosen", style: { "border-width": 5, "border-color": "#fff", "border-style": "solid" } },
];
