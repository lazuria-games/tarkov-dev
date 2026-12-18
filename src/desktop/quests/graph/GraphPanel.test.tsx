import { type Ref, useImperativeHandle } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";

import { viewsReducer, viewsLoaded } from "../../views/viewsSlice";
import { defaultViews } from "../../views/types";
import * as actualGraph from "./use-quest-graph" with { rstest: "importActual" };
import GraphPanel from "./GraphPanel";
import type { GraphHandle } from "./GraphCanvas";

const mocks = rs.hoisted(() => ({
    zoomBy: rs.fn<(factor: number) => void>(),
    showAll: rs.fn<() => void>(),
    mounted: rs.fn<() => void>(),
    worked: rs.fn<() => void>(),
    broken: { value: "" },
    importFails: { value: false },
}));
function MockCanvas({ ref }: { ref?: Ref<GraphHandle> }) {
    if (mocks.broken.value) throw new Error(mocks.broken.value);
    mocks.mounted();
    useImperativeHandle(ref, () => ({ zoomBy: mocks.zoomBy, showAll: mocks.showAll }), []);
    return <div data-testid="canvas" />;
}
// A module with a `then`, which `import()` calls: that is how it is made to fail once.
rs.mock("./GraphCanvas", () => ({
    default: MockCanvas,
    get then() {
        if (!mocks.importFails.value) return undefined;
        mocks.importFails.value = false;
        return (_resolve: unknown, reject: (error: Error) => void) => reject(new Error("no such file"));
    },
}));
rs.mock("./use-quest-graph", () => ({
    useQuestGraph: (...args: Parameters<typeof actualGraph.useQuestGraph>) => {
        mocks.worked();
        return actualGraph.useQuestGraph(...args);
    },
}));

let sizes = { area: 0, list: 0 };
const realHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!;

// jsdom has no pointer events; this one keeps the mouse's position and buttons.
class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
    }
}

beforeEach(() => {
    window.PointerEvent ??= TestPointerEvent as unknown as typeof PointerEvent;
    sizes = { area: 0, list: 0 };
    mocks.broken.value = "";
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        get(this: HTMLElement) {
            if (this.classList.contains("desktop-graph-area")) return sizes.area;
            return this.dataset.testid === "list" ? sizes.list : 0;
        },
    });
});
afterEach(() => {
    cleanup();
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", realHeight);
    rs.clearAllMocks();
});

function setup(graph = defaultViews.graph) {
    const store = configureStore({ reducer: { views: viewsReducer } });
    store.dispatch(viewsLoaded({ ...defaultViews, graph }));
    const onChoose = rs.fn<(id: string | null) => void>();
    const saved = () => store.getState().views.data.graph;
    const view = render(
        <Provider store={store}>
            <GraphPanel
                quests={[]}
                faction="USEC"
                states={new Map()}
                tracked={new Set()}
                choice={{ id: "q" }}
                onChoose={onChoose}
            />
            <div data-testid="list" />
        </Provider>,
    );
    return { store, onChoose, saved, ...view };
}

const handleOf = () => screen.getByRole("separator", { name: "Graph height" });
const pointer = (y: number, extra: object = {}) => ({ button: 0, pointerId: 1, clientY: y, ...extra });

// First of the tests: the module is loaded the first time the panel opens, and a failure of that
// has to be in front of the others, which load it for good.
test("a graph that failed to load is tried again when the panel is opened again", async () => {
    mocks.importFails.value = true;
    const { saved } = setup();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The quest graph stopped working: no such file.");
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    expect(saved().open).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    await screen.findByTestId("canvas");
    expect(screen.queryByRole("alert")).toBeNull();
});

test("the list comes first: nothing is worked out before its rows are there", async () => {
    const frames: FrameRequestCallback[] = [];
    const wait = rs.spyOn(window, "requestAnimationFrame").mockImplementation((frame) => frames.push(frame));
    const runFrame = () => act(() => frames.splice(0).forEach((frame) => frame(0)));
    setup();
    expect(mocks.worked).not.toHaveBeenCalled();
    runFrame(); // in this one the list mounts its rows
    expect(mocks.worked).not.toHaveBeenCalled();
    runFrame();
    expect(mocks.worked).toHaveBeenCalled();
    wait.mockRestore();
    await screen.findByTestId("canvas");
});

test("closing and opening is saved, and a closed graph isn't loaded", async () => {
    const { saved } = setup();
    await screen.findByTestId("canvas");
    expect(mocks.worked).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    expect(saved().open).toBe(false);
    expect(screen.queryByTestId("canvas")).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();

    mocks.worked.mockClear();
    mocks.mounted.mockClear();
    cleanup();
    setup({ open: false, height: 400 });
    expect(mocks.worked).not.toHaveBeenCalled();
    expect(mocks.mounted).not.toHaveBeenCalled();
});

test("closed from the start, opening it works the graph out", async () => {
    const { saved } = setup({ open: false, height: 300 });
    expect(screen.queryByTestId("canvas")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    expect(saved().open).toBe(true);
    await screen.findByTestId("canvas");
});

test("the buttons zoom", async () => {
    setup();
    await screen.findByTestId("canvas");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(mocks.zoomBy).toHaveBeenLastCalledWith(1.4);
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(mocks.zoomBy).toHaveBeenLastCalledWith(1 / 1.4);
});

test("Show all clears the choice", async () => {
    const { onChoose } = setup();
    await screen.findByTestId("canvas");
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(onChoose).toHaveBeenCalledWith(null);
    expect(mocks.showAll).toHaveBeenCalledTimes(1);
});

test("dragging saves the height once, on release", () => {
    const { saved, store } = setup();
    sizes = { area: 400, list: 500 };
    let writes = 0;
    store.subscribe(() => writes++);
    const handle = handleOf();
    expect(handle.getAttribute("aria-valuenow")).toBe("400");
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerMove(handle, pointer(150));
    expect(handle.getAttribute("aria-valuenow")).toBe("450");
    fireEvent.pointerMove(handle, pointer(130));
    expect(handle.getAttribute("aria-valuenow")).toBe("430");
    expect(saved().height).toBe(400);
    expect(writes).toBe(0);
    fireEvent.pointerUp(handle, pointer(130));
    expect(saved().height).toBe(430);
    expect(writes).toBe(1);
});

test("dragging stops when the button is released, and a cancelled drag goes back", () => {
    const { saved } = setup();
    sizes = { area: 400, list: 500 };
    const handle = handleOf();
    fireEvent.pointerMove(handle, pointer(300));
    expect(handle.getAttribute("aria-valuenow")).toBe("400");
    fireEvent.pointerDown(handle, pointer(100, { button: 2 }));
    fireEvent.pointerMove(handle, pointer(200));
    expect(handle.getAttribute("aria-valuenow")).toBe("400");
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerMove(handle, pointer(160));
    fireEvent.pointerCancel(handle, pointer(160));
    expect(handle.getAttribute("aria-valuenow")).toBe("400");
    fireEvent.pointerMove(handle, pointer(200));
    expect(handle.getAttribute("aria-valuenow")).toBe("400");
    expect(saved().height).toBe(400);
});

test("a click on the handle, or a key at the limit, saves nothing", () => {
    const { saved, store } = setup({ open: true, height: 700 });
    // The window shows 250 of the saved 700.
    sizes = { area: 250, list: 160 };
    let writes = 0;
    store.subscribe(() => writes++);
    const handle = handleOf();
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerUp(handle, pointer(100));
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(writes).toBe(0);
    expect(saved().height).toBe(700);
});

test("heights are whole numbers", () => {
    const { saved } = setup();
    sizes = { area: 400, list: 500 };
    const handle = handleOf();
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerMove(handle, pointer(150.6));
    fireEvent.pointerUp(handle, pointer(150.6));
    expect(saved().height).toBe(451);
});

test("no text is selected while dragging", () => {
    setup();
    sizes = { area: 400, list: 500 };
    const handle = handleOf();
    fireEvent.pointerDown(handle, pointer(100));
    expect(document.body.style.userSelect).toBe("none");
    fireEvent.pointerUp(handle, pointer(100));
    expect(document.body.style.userSelect).toBe("");
});

test("dragging leaves room for the list", () => {
    const { saved } = setup();
    // 400 + 300 - 160 leaves the list its 160 px.
    sizes = { area: 400, list: 300 };
    const handle = handleOf();
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerMove(handle, pointer(900));
    expect(handle.getAttribute("aria-valuenow")).toBe("540");
    fireEvent.pointerUp(handle, pointer(900));
    expect(saved().height).toBe(540);
    // And never under 160.
    fireEvent.pointerDown(handle, pointer(900));
    fireEvent.pointerMove(handle, pointer(0));
    expect(handle.getAttribute("aria-valuenow")).toBe("160");
});

test("a window too small for both counts the limit as 160", () => {
    setup();
    sizes = { area: 160, list: 100 };
    const handle = handleOf();
    fireEvent.pointerDown(handle, pointer(100));
    fireEvent.pointerMove(handle, pointer(200));
    expect(handle.getAttribute("aria-valuenow")).toBe("160");
});

test("the arrow keys change the height", () => {
    const { saved } = setup();
    sizes = { area: 400, list: 300 };
    const handle = handleOf();
    expect(handle.getAttribute("aria-valuemin")).toBe("160");
    expect(handle.getAttribute("aria-orientation")).toBe("horizontal");
    expect(handle.tabIndex).toBe(0);
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(saved().height).toBe(420);
    expect(handle.getAttribute("aria-valuenow")).toBe("420");
    sizes = { area: 420, list: 280 };
    fireEvent.keyDown(handle, { key: "ArrowUp" });
    expect(saved().height).toBe(400);
    // The list has 170 px: the graph may grow by 10 only.
    sizes = { area: 400, list: 170 };
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(saved().height).toBe(410);
    sizes = { area: 410, list: 160 };
    fireEvent.keyDown(handle, { key: "ArrowDown" });
    expect(saved().height).toBe(410);
});

test("a graph that fails leaves a message", async () => {
    mocks.broken.value = "no canvas";
    const { saved } = setup();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The quest graph stopped working: no canvas. The list still works.");
    // The panel still has its header, and closing and opening tries again.
    mocks.broken.value = "";
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    expect(saved().open).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Quest graph/ }));
    await screen.findByTestId("canvas");
    expect(screen.queryByRole("alert")).toBeNull();
});

test("the legend names every state", () => {
    setup();
    const legend = screen.getByRole("list", { name: "Legend" });
    for (const label of ["Locked", "Available", "Accepted", "Ready to turn in", "Turned in", "Failed"]) {
        expect(within(legend).getByText(label)).toBeTruthy();
    }
    expect(within(legend).getByText("complete that many of the trader's quests")).toBeTruthy();
    expect(within(legend).getByText("accepting is enough")).toBeTruthy();
    expect(within(legend).getByText("must have failed")).toBeTruthy();
});

test("the drawing area has the saved height", () => {
    setup({ open: true, height: 333 });
    const area = document.querySelector<HTMLElement>(".desktop-graph-area")!;
    expect(area.style.flex).toBe("0 1 333px");
});
