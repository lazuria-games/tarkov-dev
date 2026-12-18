import { StrictMode, createRef, useState } from "react";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { Core, CytoscapeOptions } from "cytoscape";
import * as actual from "cytoscape" with { rstest: "importActual" };

import type { QuestState } from "../../tracker/types";
import GraphCanvas, { type GraphHandle } from "./GraphCanvas";
import { STATE_COLORS } from "./graph-colors";
import { cameraFor, nearNodes } from "./graph-focus";
import { layoutGraph } from "./graph-layout";
import { forgetGraph, graphMemory } from "./graph-memory";
import { BAND_PAD, bend } from "./graph-style";
import type { Choice, GraphNode, Point, QuestGraph } from "./types";

// The real cytoscape without a canvas, kept here so the tests can look at it. Its own mouse handlers
// only come with the drawing part, which one test asks for.
const drawn: Core[] = [];
let headless = true;
rs.mock("cytoscape", () => ({
    default: (options: CytoscapeOptions) => {
        const real = (actual as unknown as { default: (options: CytoscapeOptions) => Core }).default;
        const cy = real({ ...options, headless, styleEnabled: true });
        drawn.push(cy);
        return cy;
    },
}));
const cy = () => drawn[drawn.length - 1]!;

const quest = (id: string, traderId = "t-skier", needs: string[] = []): GraphNode => ({
    kind: "quest",
    id,
    traderId,
    name: `Quest ${id}`,
    needs,
});
// a → b → c → d → e in a chain, f from another trader on its own, a gate in front of c and g.
const GRAPH: QuestGraph = {
    lanes: [
        { traderId: "t-prapor", name: "Prapor", color: "#d0643f" },
        { traderId: "t-skier", name: "Skier", color: "#6f8fd6" },
    ],
    nodes: [
        quest("a"),
        quest("b", "t-skier", ["Player level 15", "Fence reputation 3"]),
        quest("c"),
        quest("d"),
        quest("e"),
        quest("f", "t-prapor"),
        quest("g"),
        {
            kind: "gate",
            id: "gate:v:3",
            traderId: "t-skier",
            label: "3 quests · LL2",
            title: "Complete 3 quests for Skier at loyalty level 2",
            level: 2,
            count: 3,
        },
    ],
    links: [
        { from: "a", to: "b", kind: "complete" },
        { from: "b", to: "c", kind: "accept" },
        { from: "c", to: "d", kind: "complete" },
        { from: "d", to: "e", kind: "fail" },
        { from: "gate:v:3", to: "c", kind: "gate" },
        { from: "gate:v:3", to: "g", kind: "gate" },
    ],
};
const LAYOUT = layoutGraph(GRAPH);
const STATES = new Map<string, { state: QuestState }>([
    ["a", { state: "turnedIn" }],
    ["b", { state: "accepted" }],
]);
const NONE: ReadonlySet<string> = new Set();

let view = { width: 1250, height: 400 };
let calm = true; // "show no animations", so that the camera is there at once

beforeEach(() => {
    view = { width: 1250, height: 400 };
    calm = true;
    headless = true;
    rs.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => view.width);
    rs.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => view.height);
    Object.assign(window, { matchMedia: () => ({ matches: calm }) });
});

afterEach(() => {
    cleanup();
    forgetGraph();
    drawn.length = 0;
    rs.restoreAllMocks();
    Object.assign(window, { matchMedia: undefined });
});

const onChoose = rs.fn<(id: string | null) => void>();
type Shown = {
    graph?: QuestGraph;
    states?: typeof STATES;
    tracked?: ReadonlySet<string>;
    choice?: Choice | null;
};
const handle = createRef<GraphHandle>();
const canvas = ({ graph = GRAPH, states = STATES, tracked = NONE, choice = null }: Shown = {}) => (
    <GraphCanvas
        ref={handle}
        graph={graph}
        layout={graph === GRAPH ? LAYOUT : layoutGraph(graph)}
        states={states}
        tracked={tracked}
        choice={choice}
        onChoose={onChoose}
    />
);

const camera = () => ({ zoom: cy().zoom(), pan: { ...cy().pan() } });
const center = () => {
    const { zoom, pan } = camera();
    return { x: (view.width / 2 - pan.x) / zoom, y: (view.height / 2 - pan.y) / zoom };
};
const litIds = () =>
    cy()
        .nodes(".quest, .gate")
        .filter((node) => !node.hasClass("dim"))
        .map((node) => node.id())
        .sort();
const resize = (width: number, height: number) => {
    view = { width, height };
    act(() => void cy().resize());
};
const userPans = () =>
    act(() => {
        cy().panBy({ x: 30, y: 10 });
        cy().emit("dragpan");
    });

function expectEverything(layout = LAYOUT) {
    const { zoom, pan } = camera();
    const [left, top] = [pan.x - BAND_PAD * zoom, pan.y - BAND_PAD * zoom];
    const right = pan.x + (layout.width + BAND_PAD) * zoom;
    const bottom = pan.y + (layout.height + BAND_PAD) * zoom;
    expect(Math.min(left, top)).toBeCloseTo(10);
    expect(left).toBeCloseTo(view.width - right);
    expect(top).toBeCloseTo(view.height - bottom);
}
function expectLooksAt(id: string, steps = 2) {
    const points = [...nearNodes(GRAPH, id, steps)].map((near) => LAYOUT.positions.get(near)!);
    const wanted = cameraFor(points, LAYOUT.positions.get(id)!, view);
    expect(cy().zoom()).toBeCloseTo(wanted.zoom);
    expect(center().x).toBeCloseTo(wanted.center.x);
    expect(center().y).toBeCloseTo(wanted.center.y);
}

function expectMiddle(middle: Point) {
    expect(center().x).toBeCloseTo(middle.x);
    expect(center().y).toBeCloseTo(middle.y);
}

test("draws every quest, gate and link", () => {
    render(canvas({ tracked: new Set(["a", "c"]) }));
    expect(screen.getByRole("img", { name: "Quest graph. The list below has the same quests." })).toBeTruthy();
    expect(cy().nodes(".quest")).toHaveLength(7);
    expect(cy().nodes(".gate")).toHaveLength(1);
    expect(cy().nodes(".band")).toHaveLength(2);
    expect(cy().edges()).toHaveLength(6);
    for (const node of GRAPH.nodes) {
        expect(cy().getElementById(node.id).position()).toEqual(LAYOUT.positions.get(node.id));
    }
    const label = (id: string) => cy().getElementById(id).style("label");
    expect(label("a")).toBe("★ ✓ Quest a");
    expect(label("b")).toBe("Quest b");
    expect(label("c")).toBe("★ Quest c");
    expect(label("gate:v:3")).toBe("3 quests · LL2");
    expect(cy().getElementById("b>c").style("line-style")).toBe("dotted");
    expect(cy().getElementById("d>e").style("line-style")).toBe("dashed");
    expect(cy().getElementById("a").style("shape")).toBe("round-rectangle");
    expect(cy().getElementById("gate:v:3").style("shape")).toBe("hexagon");
    expect(cy().getElementById("a>b").style("edge-distances")).toBe("endpoints");
    expect(screen.getByText("Prapor")).toBeTruthy();
    expectEverything();
});

test("lines leave a box to the right and arrive from the left", () => {
    const [start, end] = [
        { x: 100, y: 50 },
        { x: 400, y: 250 },
    ];
    const { weights, distances } = bend(start, end);
    const length = Math.hypot(300, 200);
    const points = weights.map((weight, i) => ({
        x: start.x + 300 * weight - (200 / length) * distances[i]!,
        y: start.y + 200 * weight + (300 / length) * distances[i]!,
    }));
    expect(points[0]!.x).toBeCloseTo(175);
    expect(points[0]!.y).toBeCloseTo(50);
    expect(points[1]!.x).toBeCloseTo(325);
    expect(points[1]!.y).toBeCloseTo(250);
});

test("a click on a quest and on a gate chooses it, one on an empty spot chooses nothing", () => {
    render(canvas());
    onChoose.mockClear();
    act(() => void cy().getElementById("b").emit("tap"));
    act(() => void cy().getElementById("gate:v:3").emit("tap"));
    act(() => void cy().emit("tap"));
    expect(onChoose.mock.calls).toEqual([["b"], ["gate:v:3"], [null]]);
    // Bands and lines let the click through, and are never reported.
    expect(cy().nodes(".band").first().style("events")).toBe("no");
    expect(cy().edges().first().style("events")).toBe("no");
    act(() => void cy().nodes(".band").first().emit("tap"));
    act(() => void cy().edges().first().emit("tap"));
    expect(onChoose).toHaveBeenCalledTimes(3);
});

// cytoscape with its mouse handlers: a canvas that takes every call and draws nothing, and the sizes
// that jsdom doesn't know.
function withMouse() {
    headless = false;
    rs.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(0, 0, view.width, view.height),
    );
    const computed = window.getComputedStyle.bind(window);
    rs.spyOn(window, "getComputedStyle").mockImplementation((element) => {
        const style = computed(element);
        return Object.assign(Object.create(style) as CSSStyleDeclaration, {
            getPropertyValue: (name: string) => style.getPropertyValue(name) || "0px",
        });
    });
    const context = new Proxy({} as Record<string, unknown>, {
        get: (target, key) =>
            key in target ? target[key as string] : key === "measureText" ? () => ({ width: 50 }) : () => {},
    });
    rs.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
}
// As the mouse does it, through cytoscape's own handlers.
const mouse = (type: string, { x, y }: Point, detail = 1) =>
    act(() => {
        const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, detail };
        const event = new MouseEvent(type, init);
        Object.defineProperty(event, "which", { value: 1 });
        cy().container()!.querySelector("canvas")!.dispatchEvent(event);
    });
function WithState() {
    const [choice, setChoice] = useState<Choice | null>(null);
    return (
        <GraphCanvas
            graph={GRAPH}
            layout={LAYOUT}
            states={STATES}
            tracked={NONE}
            choice={choice}
            onChoose={(id) => {
                onChoose(id);
                setChoice(id === null ? null : { id });
            }}
        />
    );
}

test("a drag moves the graph, from a box as from an empty spot", () => {
    withMouse();
    render(<WithState />);
    onChoose.mockClear();
    for (const start of [cy().getElementById("b").renderedPosition(), { x: 3, y: 3 }]) {
        const { pan } = camera();
        const from = { ...start };
        mouse("mousedown", from);
        mouse("mousemove", { x: from.x + 20, y: from.y + 10 });
        mouse("mousemove", { x: from.x + 50, y: from.y + 25 });
        mouse("mouseup", { x: from.x + 50, y: from.y + 25 });
        expect(camera().pan.x).toBeCloseTo(pan.x + 50);
        expect(camera().pan.y).toBeCloseTo(pan.y + 25);
    }
    expect(onChoose).not.toHaveBeenCalled();
});

test("the second click of a double click does nothing", () => {
    withMouse();
    for (const still of [true, false]) {
        calm = still;
        const { unmount } = render(<WithState />);
        onChoose.mockClear();
        const spot = { ...cy().getElementById("a").renderedPosition() };
        mouse("mousedown", spot);
        mouse("mouseup", spot);
        expect(onChoose.mock.calls).toEqual([["a"]]);
        // By now the camera has moved or is on its way, and something else is under the pointer.
        if (still) expect(cy().getElementById("a").renderedPosition()).not.toEqual(spot);
        mouse("mousedown", spot, 2);
        expect(cy().animated()).toBe(!still);
        mouse("mouseup", spot, 2);
        expect(onChoose).toHaveBeenCalledTimes(1);
        expect(litIds()).toEqual(["a", "b", "c", "d", "e"]);
        unmount();
        forgetGraph();
    }
});

test("choosing lights the chain and dims the rest", () => {
    const { rerender } = render(canvas());
    rerender(canvas({ choice: { id: "b" } }));
    expect(litIds()).toEqual(["a", "b", "c", "d", "e"]);
    expect(Number(cy().getElementById("f").style("opacity"))).toBeCloseTo(0.12);
    expect(cy().getElementById("b").numericStyle("border-width")).toBe(5);
    expect(cy().getElementById("a").numericStyle("border-width")).toBe(2);
    expect(cy().getElementById("a>b").hasClass("lit")).toBe(true);
    expect(cy().getElementById("gate:v:3>g").hasClass("dim")).toBe(true);
    expectLooksAt("b");

    rerender(canvas({ choice: { id: "gate:v:3" } }));
    expect(litIds()).toEqual(["c", "g", "gate:v:3"]);
    expectLooksAt("gate:v:3", 1);

    const before = camera();
    rerender(canvas());
    expect(litIds()).toHaveLength(8);
    expect(cy().elements(".chosen, .lit")).toHaveLength(0);
    expect(camera()).toEqual(before);
});

test("an unknown choice leaves the picture alone", () => {
    const { rerender } = render(canvas({ choice: { id: "b" } }));
    const before = camera();
    rerender(canvas({ choice: { id: "gone" } }));
    expect(camera()).toEqual(before);
    expect(cy().elements(".chosen, .lit, .dim")).toHaveLength(0);
});

test("choosing the same quest again moves the camera back", () => {
    const { rerender } = render(canvas({ choice: { id: "b" } }));
    userPans();
    rerender(canvas({ choice: { id: "b" } }));
    expectLooksAt("b");
});

test("new states and stars keep the camera", () => {
    const choice = { id: "b" };
    const { rerender } = render(canvas({ choice }));
    userPans();
    const [before, picture, lit] = [camera(), cy(), litIds()];
    const states = new Map(STATES).set("b", { state: "turnedIn" });
    rerender(canvas({ choice, states, tracked: new Set(["b"]) }));
    expect(cy()).toBe(picture);
    expect(camera()).toEqual(before);
    expect(litIds()).toEqual(lit);
    expect(cy().getElementById("b").style("label")).toBe("★ ✓ Quest b");
    expect(cy().getElementById("b").hasClass("turnedIn")).toBe(true);
    expect(cy().getElementById("b").hasClass("accepted")).toBe(false);
});

test("a new graph keeps the camera and the light", () => {
    const choice = { id: "b" };
    const { rerender } = render(canvas({ choice }));
    userPans();
    const before = camera();
    rerender(canvas({ choice, graph: { ...GRAPH, nodes: [...GRAPH.nodes, quest("h")] } }));
    expect(cy().nodes(".quest")).toHaveLength(8);
    expect(camera()).toEqual(before);
    expect(litIds()).toEqual(["a", "b", "c", "d", "e"]);
});

test("coming back finds the same camera", () => {
    const choice = { id: "b" };
    const first = render(canvas({ choice }));
    userPans();
    const before = camera();
    first.unmount();
    render(canvas({ choice }));
    expect(drawn).toHaveLength(2);
    expect(camera()).toEqual(before);
});

test("coming back to a view of another size keeps the middle", () => {
    const choice = { id: "b" };
    const first = render(canvas({ choice }));
    userPans();
    const middle = center();
    first.unmount();
    view = { width: 800, height: 200 };
    render(canvas({ choice }));
    expectMiddle(middle);
});

test("coming back while everything showed fits the size of now", () => {
    render(canvas()).unmount();
    view = { width: 700, height: 300 };
    render(canvas());
    expectEverything();
});

test("a choice made meanwhile wins over the remembered camera", () => {
    const first = render(canvas({ choice: { id: "b" } }));
    userPans();
    first.unmount();
    calm = false; // there at once all the same
    render(canvas({ choice: { id: "b" } }));
    expectLooksAt("b");
});

test("the double effects of development change nothing", () => {
    render(<StrictMode>{canvas({ choice: { id: "b" } })}</StrictMode>);
    expect(drawn).toHaveLength(2);
    expect(drawn[0]!.destroyed()).toBe(true);
    expect(litIds()).toEqual(["a", "b", "c", "d", "e"]);
    expectLooksAt("b");
});

test("showAll shows everything", () => {
    render(canvas({ choice: { id: "b" } }));
    act(() => handle.current!.showAll());
    expectEverything();
});

test("the buttons zoom around the middle, no closer than 2", () => {
    render(canvas({ choice: { id: "b" } }));
    const [zoom, middle] = [cy().zoom(), center()];
    act(() => handle.current!.zoomBy(1.4));
    expect(cy().zoom()).toBeCloseTo(zoom * 1.4);
    expect(center().x).toBeCloseTo(middle.x);
    for (let i = 0; i < 5; i++) act(() => handle.current!.zoomBy(1.4));
    expect(cy().zoom()).toBe(2);
});

test("a longer graph fits everything again until the player moves", () => {
    const longer = (id: string, from: string, graph: QuestGraph): QuestGraph => ({
        ...graph,
        nodes: [...graph.nodes, quest(id)],
        links: [...graph.links, { from, to: id, kind: "complete" }],
    });
    const { rerender } = render(canvas());
    const more = longer("h", "e", GRAPH);
    rerender(canvas({ graph: more }));
    expectEverything(layoutGraph(more));
    userPans();
    const before = camera();
    rerender(canvas({ graph: longer("i", "h", more) }));
    expect(camera()).toEqual(before);
});

test("a new size fits everything again until the player moves", () => {
    render(canvas());
    resize(900, 500);
    expectEverything();
    userPans();
    const [zoom, middle] = [cy().zoom(), center()];
    resize(600, 300);
    expect(cy().zoom()).toBe(zoom);
    expectMiddle(middle);
});

test("a chosen quest stays in the middle of a lower view", () => {
    const { rerender } = render(canvas({ choice: { id: "b" } }));
    const middle = center();
    resize(1250, 160);
    expectMiddle(middle);
    // A view that was hidden meanwhile is as it was.
    resize(0, 0);
    resize(1250, 300);
    expectMiddle(middle);
    // A choice made while it is hidden shows when it is back.
    view = { width: 0, height: 0 };
    rerender(canvas({ choice: { id: "f" } }));
    resize(1250, 300);
    expectLooksAt("f");
});

test("a new size during a glide doesn't leave it off center", async () => {
    const { rerender } = render(canvas());
    calm = false;
    rerender(canvas({ choice: { id: "f" } }));
    expect(cy().animated()).toBe(true);
    resize(1250, 300);
    await waitFor(() => expect(cy().animated()).toBe(false));
    expectMiddle(LAYOUT.positions.get("f")!);
});

test("without a size it waits, and shows everything once it has one", () => {
    view = { width: 0, height: 0 };
    render(canvas());
    act(() => {
        handle.current!.zoomBy(1.4);
        handle.current!.showAll();
    });
    expect(camera()).toEqual({ zoom: 1, pan: { x: 0, y: 0 } });
    resize(1250, 400);
    expectEverything();
});

test("the camera glides, and stops when the player grabs the view", async () => {
    const { rerender } = render(canvas());
    const start = cy().zoom();
    calm = false;
    rerender(canvas({ choice: { id: "b" } }));
    expect(cy().zoom()).toBe(start);
    await waitFor(() => expect(cy().animated()).toBe(false));
    expectLooksAt("b");

    rerender(canvas({ choice: { id: "f" } }));
    expect(cy().animated()).toBe(true);
    act(() => void cy().emit("tapstart"));
    expect(cy().animated()).toBe(false);
});

test("going away during a glide remembers where it was going", () => {
    const { rerender, unmount } = render(canvas());
    calm = false;
    const choice = { id: "b" };
    rerender(canvas({ choice }));
    unmount();
    expect(graphMemory.camera?.choice).toBe(choice);
    render(canvas({ choice }));
    expectLooksAt("b");
});

test("pointing at a quest tells what else it needs", () => {
    render(canvas());
    const point = (id: string) =>
        act(
            () =>
                void cy()
                    .getElementById(id)
                    .emit({ type: "mouseover", renderedPosition: { x: 1240, y: 390 } } as never),
        );
    point("b");
    const tip = screen.getByText("Quest b").parentElement!;
    expect(tip.textContent).toBe("Quest bSkier · AcceptedAlso needs:Player level 15Fence reputation 3");
    point("gate:v:3");
    expect(screen.getByText("Complete 3 quests for Skier at loyalty level 2")).toBeTruthy();
    expect(screen.queryByText("Quest b")).toBeNull();
    act(() => void cy().getElementById("gate:v:3").emit("mouseout"));
    expect(screen.queryByText(/Complete 3 quests/)).toBeNull();
    point("a");
    expect(screen.queryByText("Also needs:")).toBeNull();
    userPans();
    expect(screen.queryByText("Quest a")).toBeNull();
});

test("the names of the traders stay in sight with their band", () => {
    render(canvas());
    const name = screen.getByText("Skier");
    const spot = () => name.style.transform.match(/-?[\d.]+/g)!.map(Number) as [number, number];
    const { zoom, pan } = camera();
    const band = LAYOUT.bands.find((b) => b.traderId === "t-skier")!;
    expect(spot()[0]).toBeLessThanOrEqual(pan.x);
    expect(spot()[1]).toBeGreaterThan(pan.y + (band.top - BAND_PAD) * zoom - 1);
    // The band's start is far to the left and above: the name waits at the corner.
    act(() => void cy().viewport({ zoom: 1, pan: { x: -600, y: -band.top - 60 } }));
    expect(spot()).toEqual([8, 4]);
    expect(name.style.visibility).toBe("visible");
    act(() => void cy().viewport({ zoom: 1, pan: { x: 0, y: 2000 } }));
    expect(name.style.visibility).toBe("hidden");
});

test("names that would run into each other are left out", () => {
    rs.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(16);
    render(canvas());
    const shown = () => ["Prapor", "Skier"].filter((name) => screen.getByText(name).style.visibility === "visible");
    expect(shown()).toEqual(["Prapor", "Skier"]);
    act(() => void cy().viewport({ zoom: 0.05, pan: { x: 100, y: 100 } }));
    expect(shown()).toEqual(["Prapor"]);
    // The next band's name shows when the first band is out of the view.
    act(() => void cy().viewport({ zoom: 0.05, pan: { x: 100, y: -4 } }));
    expect(shown()).toEqual(["Skier"]);
});

test("the names are drawn again when the app's font comes late", async () => {
    let arrive = () => {};
    const load = () => new Promise<void>((resolve) => (arrive = resolve));
    Object.defineProperty(document, "fonts", { configurable: true, value: { check: () => false, load } });
    render(canvas());
    const font = () => cy().getElementById("a").style("font-family");
    const before = font();
    await act(async () => arrive());
    // Another value, or cytoscape would take its stored pictures of the names.
    expect(font()).not.toBe(before);
    expect(font()).toMatch(/^bender/);
    Reflect.deleteProperty(document, "fonts");
});

test("far away the bright colors show", () => {
    render(canvas());
    const fill = () => cy().getElementById("b").style("background-color");
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")})`;
    act(() => void cy().zoom(0.5));
    expect(fill()).toBe(rgb(STATE_COLORS.accepted.near));
    act(() => void cy().zoom(0.3));
    expect(fill()).toBe(rgb(STATE_COLORS.accepted.far));
    act(() => void cy().zoom(0.5));
    expect(fill()).toBe(rgb(STATE_COLORS.accepted.near));
});
