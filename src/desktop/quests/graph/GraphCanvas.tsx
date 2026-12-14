import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import cytoscape, { type Core, type EventObject } from "cytoscape";

import type { QuestState } from "../../tracker/types";
import { STATE_LABELS } from "../quest-text";
import { STATE_COLORS } from "./graph-colors";
import { type Camera, cameraFor, litNodes, nearNodes } from "./graph-focus";
import { graphMemory } from "./graph-memory";
import { BAND_PAD, FAR_ZOOM, GRAPH_STYLE, LATE_FONT, graphElements } from "./graph-style";
import type { Choice, GraphLayout, GraphNode, Point, QuestGraph } from "./types";
import "./graph-canvas.css";

export type GraphHandle = { zoomBy: (factor: number) => void; showAll: () => void };

type Picture = {
    graph: QuestGraph;
    layout: GraphLayout;
    states: ReadonlyMap<string, { state: QuestState }>;
    tracked: ReadonlySet<string>;
    choice: Choice | null;
};
type Props = Picture & {
    onChoose: (id: string | null) => void; // null: a click on an empty spot
    ref?: Ref<GraphHandle>;
};
type Size = { width: number; height: number };
type View = { zoom: number; pan: Point };

const MIN_ZOOM = 0.03;
const MAX_ZOOM = 2;
const MARGIN = 10; // around everything
const GLIDE_MS = 300;
const NAME_GAP = 10; // between a trader's name and the band
const EDGE = 4; // what names and tooltip keep from the view's edges
const ALL_STATES = Object.keys(STATE_COLORS).join(" ");

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const sizeOf = (element: HTMLElement): Size => ({ width: element.clientWidth, height: element.clientHeight });
const hasSize = (size: Size) => size.width > 0 && size.height > 0;
const noAnimations = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function everything({ width, height }: GraphLayout, view: Size): Camera {
    const zoom = Math.min(
        (view.width - 2 * MARGIN) / (width + 2 * BAND_PAD),
        (view.height - 2 * MARGIN) / (height + 2 * BAND_PAD),
    );
    return { zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM), center: { x: width / 2, y: height / 2 } };
}

// Null when there is no choice, or one that the graph doesn't have.
function aroundChoice({ graph, layout, choice }: Picture, view: Size): Camera | null {
    const chosen = choice && graph.nodes.find((node) => node.id === choice.id);
    const at = chosen && layout.positions.get(chosen.id);
    if (!at) return null;
    // A gate shows the quests it opens, not what those lead to.
    const near = nearNodes(graph, chosen.id, chosen.kind === "gate" ? 1 : 2);
    const points = [...near].map((id) => layout.positions.get(id)).filter((point) => point !== undefined);
    return cameraFor(points, at, view);
}

function paintQuests(cy: Core, { graph, states, tracked }: Picture) {
    for (const node of graph.nodes) {
        if (node.kind !== "quest") continue;
        const box = cy.getElementById(node.id);
        const state = states.get(node.id)?.state ?? "locked";
        if (!box.hasClass(state)) box.removeClass(ALL_STATES).addClass(state);
        const label = `${tracked.has(node.id) ? "★ " : ""}${state === "turnedIn" ? "✓ " : ""}${node.name}`;
        if (box.data("label") !== label) box.data("label", label);
    }
}

function light(cy: Core, { graph, choice }: Picture) {
    cy.elements(".dim, .lit, .chosen").removeClass("dim lit chosen");
    const lit = choice ? litNodes(graph, choice.id) : new Set<string>();
    if (!choice || lit.size === 0) return;
    cy.nodes(".quest, .gate").forEach((node) => void (lit.has(node.id()) || node.addClass("dim")));
    cy.edges().forEach((line) => {
        line.addClass(lit.has(line.source().id()) && lit.has(line.target().id()) ? "lit" : "dim");
    });
    cy.getElementById(choice.id).addClass("chosen");
}

// Each name is beside its band, or at the edge of the view where there is no room for that.
function placeNames(names: HTMLElement, { bands, width }: GraphLayout, { zoom, pan }: View, view: Size) {
    const elements = [...names.children] as HTMLElement[];
    const column = Math.max(0, ...elements.map((name) => name.offsetWidth)) + NAME_GAP;
    const left = pan.x - BAND_PAD * zoom;
    const right = pan.x + (width + BAND_PAD) * zoom;
    let taken = -Infinity; // the lower edge of the last name shown
    bands.forEach((band, i) => {
        const name = elements[i];
        if (!name) return;
        const top = pan.y + (band.top - BAND_PAD) * zoom;
        const height = (band.height + 2 * BAND_PAD) * zoom;
        const inView = right > 0 && left < view.width && top + height > 0 && top < view.height;
        // In the middle of a band that is lower than its name.
        const y = top + Math.min(EDGE, (height - name.offsetHeight) / 2);
        const lowest = Math.max(EDGE, view.height - name.offsetHeight - EDGE);
        const spot = clamp(y, EDGE, lowest);
        const shown = inView && spot >= taken; // in a low view the bands are closer than their names
        if (shown) taken = spot + name.offsetHeight;
        name.style.visibility = shown ? "visible" : "hidden";
        name.style.transform = `translate(${Math.max(2 * EDGE, left - column)}px, ${spot}px)`;
    });
}

type Listeners = {
    onChoose: (id: string | null) => void;
    onPoint: (id: string | null, at?: Point) => void;
};
type GraphView = GraphHandle & { show: (picture: Picture) => void; close: () => void };

// The drawing and its camera. React only hands it what to show.
function openGraph(container: HTMLElement, names: HTMLElement, { onChoose, onPoint }: Listeners): GraphView {
    const cy = cytoscape({
        container,
        style: GRAPH_STYLE,
        layout: { name: "preset", fit: false },
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        autoungrabify: true,
        autounselectify: true,
        boxSelectionEnabled: false,
    });
    let shown: Picture | null = null;
    let size: Size = { width: 0, height: 0 }; // the last one it had while it was visible
    let placed = false; // the camera has its first place; it waits for the view to have a size
    let whole = false; // everything shows and the player hasn't moved since
    let goal: Camera | null = null; // where the running glide ends
    let far = false;

    const current = (): Camera => {
        const zoom = cy.zoom();
        const { x, y } = cy.pan();
        return { zoom, center: { x: (size.width / 2 - x) / zoom, y: (size.height / 2 - y) / zoom } };
    };
    const toView = ({ zoom, center }: Camera): View => ({
        zoom,
        pan: { x: size.width / 2 - center.x * zoom, y: size.height / 2 - center.y * zoom },
    });
    const halt = () => {
        cy.stop(true);
        goal = null;
    };
    const jump = (to: Camera) => {
        halt();
        cy.viewport(toView(to));
    };
    const glide = (to: Camera) => {
        if (noAnimations()) {
            jump(to);
            return;
        }
        halt();
        goal = to;
        const complete = () => {
            goal = null;
        };
        cy.animate({ ...toView(to), duration: GLIDE_MS, easing: "ease-in-out", complete });
    };

    // The first look: where the player left it, else the chosen quest, else everything.
    const place = () => {
        if (!shown || shown.graph.nodes.length === 0) return;
        placed = true;
        const { camera } = graphMemory;
        if (camera && camera.choice === shown.choice) {
            jump(camera);
            return;
        }
        const near = aroundChoice(shown, size);
        whole = near === null;
        jump(near ?? everything(shown.layout, size));
    };
    const follow = () => {
        onPoint(null);
        if (shown && placed) placeNames(names, shown.layout, { zoom: cy.zoom(), pan: cy.pan() }, size);
    };
    // Follows the size of the view, and says whether there is something to see. The middle of the view
    // stays where it is, so that a chosen quest doesn't leave through the lower edge.
    const measure = (): boolean => {
        const next = sizeOf(container);
        if (!shown || !hasSize(next)) return false;
        const changed = next.width !== size.width || next.height !== size.height;
        const [before, target] = [current(), goal];
        size = next;
        if (!placed) {
            place();
        } else if (changed && whole) {
            jump(everything(shown.layout, size));
        } else if (changed) {
            jump(before);
            if (target) glide(target);
        }
        return placed;
    };

    cy.on("zoom", () => {
        if (cy.zoom() < FAR_ZOOM === far) return;
        far = !far;
        cy.batch(() => void cy.nodes(".quest").toggleClass("far", far));
    });
    cy.on("viewport", follow);
    cy.on("resize", () => void measure());
    // cytoscape sends these only for what the player does with mouse or fingers.
    cy.on("dragpan scrollzoom pinchzoom", () => {
        halt();
        whole = false;
    });
    // After the first click of a double click the camera moves: the second one lands on whatever came
    // under the pointer, and would choose that.
    const isRepeat = (event: EventObject) => ((event.originalEvent as UIEvent | undefined)?.detail ?? 0) > 1;
    cy.on("tapstart", (event) => {
        if (!goal || isRepeat(event)) return;
        halt();
        whole = false;
    });
    const boxOf = ({ target }: EventObject): string | null =>
        target !== cy && target.is("node.quest, node.gate") ? target.id() : null;
    cy.on("tap", (event) => {
        if (isRepeat(event)) return;
        const id = boxOf(event);
        if (id !== null || event.target === cy) onChoose(id);
    });
    // Moves too: after a turn of the wheel the pointer is still on the box, without a new "over".
    cy.on("mouseover mousemove", (event) => onPoint(boxOf(event), event.renderedPosition));
    cy.on("mouseout", () => onPoint(null));

    const redraw = () => {
        if (cy.destroyed()) return;
        cy.style().selector("node.quest, node.gate").style({ "font-family": LATE_FONT }).update();
        follow();
    };
    // Without the font the names stay as they are.
    if (document.fonts?.check("14px bender") === false) document.fonts.load("14px bender").then(redraw, () => {});

    return {
        show(picture) {
            const before = shown;
            shown = picture;
            const rebuilt = before?.graph !== picture.graph || before.layout !== picture.layout;
            if (rebuilt) {
                cy.elements().remove();
                cy.add(graphElements(picture.graph, picture.layout));
            }
            cy.batch(() => {
                if (rebuilt) cy.nodes(".quest").toggleClass("far", far);
                paintQuests(cy, picture);
                if (rebuilt || before.choice !== picture.choice) light(cy, picture);
            });
            const wasPlaced = placed;
            const visible = measure();
            const near = wasPlaced && before?.choice !== picture.choice ? aroundChoice(picture, size) : null;
            if (near) {
                whole = false;
                // A hidden view goes there when it gets its size back.
                if (visible) glide(near);
                else placed = false;
            } else if (rebuilt && wasPlaced && whole && visible) {
                jump(everything(picture.layout, size));
            }
            if (rebuilt) follow();
        },
        zoomBy(factor) {
            if (!measure()) return;
            halt();
            whole = false;
            cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: size.width / 2, y: size.height / 2 } });
        },
        showAll() {
            if (!measure() || !shown) return;
            whole = true;
            glide(everything(shown.layout, size));
        },
        close() {
            // Everything is remembered as such, so that it fits the size the view has by then.
            if (placed && shown) {
                graphMemory.camera = whole ? null : { ...(goal ?? current()), choice: shown.choice };
            }
            // A late resize must not reach a picture that is gone.
            cy.removeAllListeners();
            cy.destroy();
        },
    };
}

type TipProps = { node: GraphNode; trader: string; state?: QuestState };

function TipText({ node, trader, state }: TipProps) {
    if (node.kind === "gate") return <div>{node.title}</div>;
    return (
        <>
            <div className="desktop-graph-tip-name">{node.name}</div>
            <div>{state ? `${trader} · ${STATE_LABELS[state]}` : trader}</div>
            {node.needs.length > 0 && (
                <>
                    <div className="desktop-graph-tip-needs">Also needs:</div>
                    {[...new Set(node.needs)].map((need) => (
                        <div key={need}>{need}</div>
                    ))}
                </>
            )}
        </>
    );
}

// The graph as a picture. It knows nothing of the app: it shows what it is given and reports clicks.
export default function GraphCanvas({ graph, layout, states, tracked, choice, onChoose, ref }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const namesRef = useRef<HTMLDivElement>(null);
    const tipRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<GraphView | null>(null);
    const pointerRef = useRef<Point>({ x: 0, y: 0 });
    const [pointed, setPointed] = useState<string | null>(null);

    // Below and to the right of the pointer, or where there is room.
    const placeTip = () => {
        const [tip, container] = [tipRef.current, containerRef.current];
        if (!tip || !container) return;
        const view = sizeOf(container);
        const { x, y } = pointerRef.current;
        const left = clamp(x + 14, EDGE, Math.max(EDGE, view.width - tip.offsetWidth - EDGE));
        const below = y + 16;
        const fits = below + tip.offsetHeight + EDGE <= view.height;
        const top = fits ? below : Math.max(EDGE, y - tip.offsetHeight - 10);
        tip.style.transform = `translate(${left}px, ${top}px)`;
    };
    const choose = useEffectEvent((id: string | null) => onChoose(id));
    const point = useEffectEvent((id: string | null, at?: Point) => {
        setPointed(id);
        if (at) pointerRef.current = { x: at.x, y: at.y };
        placeTip();
    });

    useEffect(() => {
        const view = openGraph(containerRef.current!, namesRef.current!, {
            onChoose: (id) => choose(id),
            onPoint: (id, at) => point(id, at),
        });
        viewRef.current = view;
        return () => {
            viewRef.current = null;
            view.close();
        };
    }, []);
    useEffect(() => {
        viewRef.current?.show({ graph, layout, states, tracked, choice });
    }, [graph, layout, states, tracked, choice]);
    // A new text has a new size.
    useLayoutEffect(placeTip);
    useImperativeHandle(
        ref,
        () => ({
            zoomBy: (factor) => viewRef.current?.zoomBy(factor),
            showAll: () => viewRef.current?.showAll(),
        }),
        [],
    );

    const lanes = new Map(graph.lanes.map((lane) => [lane.traderId, lane]));
    const node = pointed === null ? undefined : graph.nodes.find((candidate) => candidate.id === pointed);
    return (
        <div
            className="desktop-graph-canvas"
            role="img"
            aria-label="Quest graph. The list below has the same quests."
            // cytoscape doesn't tell when the pointer goes from a box straight out of the view.
            onMouseLeave={() => setPointed(null)}
        >
            {/* cytoscape empties this element when it goes: nothing of React may be inside. */}
            <div ref={containerRef} className="desktop-graph-drawing" />
            <div ref={namesRef} className="desktop-graph-names">
                {layout.bands.map(({ traderId }) => (
                    <span key={traderId} style={{ color: lanes.get(traderId)?.color }}>
                        {lanes.get(traderId)?.name}
                    </span>
                ))}
            </div>
            {node && (
                <div ref={tipRef} className="desktop-graph-tip">
                    <TipText
                        node={node}
                        trader={lanes.get(node.traderId)?.name ?? "Unknown trader"}
                        state={states.get(node.id)?.state}
                    />
                </div>
            )}
        </div>
    );
}
