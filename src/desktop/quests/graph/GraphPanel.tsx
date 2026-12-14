import {
    type KeyboardEvent,
    type PointerEvent,
    type Ref,
    type ReactNode,
    Suspense,
    lazy,
    useEffect,
    useRef,
    useState,
} from "react";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { useDispatch, useSelector } from "react-redux";

import type { DesktopDispatch, DesktopRootState } from "../../store";
import { errorMessage, sentence } from "../../shell/error-text";
import type { Faction, QuestState } from "../../tracker/types";
import { MIN_GRAPH_HEIGHT } from "../../views/types";
import { graphViewChanged } from "../../views/viewsSlice";
import { STATE_LABELS } from "../quest-text";
import type { GraphHandle } from "./GraphCanvas";
import { STATE_COLORS } from "./graph-colors";
import { useQuestGraph } from "./use-quest-graph";
import type { Choice, GraphQuest } from "./types";
import "../../shell/section.css";
import "./graph.css";

// Drawing needs cytoscape, which only an open panel pays for.
// A failed import stays failed inside `lazy`, so a failure makes a new one for the next try.
const load = () => import("./GraphCanvas");
let GraphCanvas = lazy(load);

type Props = {
    quests: GraphQuest[];
    faction: Faction;
    states: ReadonlyMap<string, { state: QuestState }>;
    tracked: ReadonlySet<string>;
    choice: Choice | null;
    onChoose: (id: string | null) => void;
};

const ZOOM_STEP = 1.4;
const KEY_STEP = 20;
const STATES = Object.keys(STATE_LABELS) as QuestState[];

// Apart from the panel so that nothing is worked out while it is closed.
function OpenGraph({ ref, ...props }: Props & { ref: Ref<GraphHandle> }) {
    const { quests, faction, ...picture } = props;
    const { graph, layout } = useQuestGraph(quests, faction);
    return <GraphCanvas ref={ref} graph={graph} layout={layout} {...picture} />;
}

// The list comes first: its rows mount in one frame, and the graph is worked out after the next.
function AfterList({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => setReady(true));
        });
        return () => cancelAnimationFrame(frame);
    }, []);
    return ready && children;
}

function Failed({ error }: FallbackProps) {
    return (
        <div className="desktop-graph-failed" role="alert">
            {`The quest graph stopped working: ${sentence(errorMessage(error))} The list still works.`}
        </div>
    );
}

function Legend() {
    return (
        <ul className="desktop-graph-legend" aria-label="Legend">
            {STATES.map((state) => (
                <li key={state}>
                    <span className="desktop-graph-swatch" style={{ background: STATE_COLORS[state].far }} />
                    {STATE_LABELS[state]}
                </li>
            ))}
            <li>
                <span className="desktop-graph-key desktop-graph-key-gate" aria-hidden="true">
                    {"\u2B21"}
                </span>
                complete that many of the trader&apos;s quests
            </li>
            <li>
                <span className="desktop-graph-key" aria-hidden="true">
                    {"\u2504"}
                </span>
                accepting is enough
            </li>
            <li className="desktop-graph-fail-text">
                <span className="desktop-graph-key desktop-graph-key-fail" aria-hidden="true">
                    {"\u2504"}
                </span>
                must have failed
            </li>
        </ul>
    );
}

type Drag = { startY: number; startHeight: number; most: number };

// What leaves the list its minimum, measured when a change starts. A window too small for both
// counts as the minimum.
function mostHeight(area: HTMLElement | null, panel: HTMLElement | null): number {
    const list = panel?.nextElementSibling;
    const free = (area?.offsetHeight ?? 0) + (list instanceof HTMLElement ? list.offsetHeight : 0);
    return Math.max(MIN_GRAPH_HEIGHT, free - MIN_GRAPH_HEIGHT);
}

const limited = (height: number, most: number) => Math.min(Math.max(Math.round(height), MIN_GRAPH_HEIGHT), most);

function useResize(saved: number, onSave: (height: number) => void) {
    const panelRef = useRef<HTMLElement>(null);
    const areaRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<Drag | null>(null);
    const [dragHeight, setDragHeight] = useState<number | null>(null);
    const height = dragHeight ?? Math.max(saved, MIN_GRAPH_HEIGHT);

    // The drawing may be smaller than what is saved, when the window is small: change from what shows.
    const shownHeight = () => areaRef.current?.offsetHeight || height;
    const mostNow = () => mostHeight(areaRef.current, panelRef.current);

    // The mouse can leave the handle's thin line; nothing under it may get selected.
    const dragging = dragHeight !== null;
    useEffect(() => {
        if (!dragging) return;
        document.body.style.userSelect = "none";
        return () => void (document.body.style.userSelect = "");
    }, [dragging]);

    const handleProps = {
        onPointerDown(event: PointerEvent<HTMLDivElement>) {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const startHeight = limited(shownHeight(), mostNow());
            dragRef.current = { startY: event.clientY, startHeight, most: mostNow() };
            setDragHeight(startHeight);
        },
        onPointerMove(event: PointerEvent<HTMLDivElement>) {
            const drag = dragRef.current;
            if (!drag) return;
            setDragHeight(limited(drag.startHeight + event.clientY - drag.startY, drag.most));
        },
        onPointerUp(event: PointerEvent<HTMLDivElement>) {
            const drag = dragRef.current;
            if (!drag) return;
            dragRef.current = null;
            const final = limited(drag.startHeight + event.clientY - drag.startY, drag.most);
            setDragHeight(null);
            if (final !== drag.startHeight) onSave(final);
        },
        // The browser took the pointer away (a lost window, a touch turned into a scroll): back to what was saved.
        onPointerCancel() {
            dragRef.current = null;
            setDragHeight(null);
        },
        onLostPointerCapture() {
            dragRef.current = null;
            setDragHeight(null);
        },
        onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
            const step = event.key === "ArrowUp" ? -KEY_STEP : event.key === "ArrowDown" ? KEY_STEP : 0;
            if (step === 0) return;
            event.preventDefault();
            const next = limited(shownHeight() + step, mostNow());
            if (next !== shownHeight()) onSave(next);
        },
    };
    return { panelRef, areaRef, height, handleProps };
}

// The graph with what goes around it: header, buttons, legend and a handle for its height.
export default function GraphPanel(props: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const { open, height: saved } = useSelector((root: DesktopRootState) => root.views.data.graph);
    const handleRef = useRef<GraphHandle>(null);
    const { panelRef, areaRef, height, handleProps } = useResize(saved, (next) =>
        dispatch(graphViewChanged({ height: next })),
    );

    const showAll = () => {
        props.onChoose(null);
        handleRef.current?.showAll();
    };

    let body: ReactNode = null;
    if (open) {
        body = (
            <>
                <div className="desktop-graph-area" ref={areaRef} style={{ flex: `0 1 ${height}px` }}>
                    {/* Absolute, so that the drawing's 100% is a number whatever the flex does. */}
                    <div className="desktop-graph-fill">
                        <ErrorBoundary FallbackComponent={Failed} onError={() => void (GraphCanvas = lazy(load))}>
                            <Suspense fallback={null}>
                                <AfterList>
                                    <OpenGraph ref={handleRef} {...props} />
                                </AfterList>
                            </Suspense>
                        </ErrorBoundary>
                    </div>
                </div>
                <Legend />
                <div
                    className="desktop-graph-handle"
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label="Graph height"
                    aria-valuenow={height}
                    aria-valuemin={MIN_GRAPH_HEIGHT}
                    tabIndex={0}
                    {...handleProps}
                />
            </>
        );
    }

    return (
        <section className="desktop-graph-panel" ref={panelRef}>
            <div className="desktop-graph-head">
                <button
                    type="button"
                    className="desktop-section-header desktop-graph-toggle"
                    aria-expanded={open}
                    onClick={() => dispatch(graphViewChanged({ open: !open }))}
                >
                    <span className="desktop-section-arrow" aria-hidden="true">
                        {open ? "\u25BE" : "\u25B8"}
                    </span>
                    <span className="desktop-section-title">Quest graph</span>
                </button>
                {open && (
                    <div className="desktop-graph-tools">
                        <button
                            type="button"
                            aria-label="Zoom out"
                            onClick={() => handleRef.current?.zoomBy(1 / ZOOM_STEP)}
                        >
                            {"\u2212"}
                        </button>
                        <button type="button" aria-label="Zoom in" onClick={() => handleRef.current?.zoomBy(ZOOM_STEP)}>
                            +
                        </button>
                        <button type="button" onClick={showAll}>
                            Show all
                        </button>
                    </div>
                )}
            </div>
            {body}
        </section>
    );
}
