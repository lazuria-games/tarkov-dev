import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";

import { serializePersisted, type PersistedFile } from "../persistence";
import desktopStore, { createDesktopStore } from "../store";
import { firLoaded } from "../fir/firSlice";
import { emptyFirData } from "../fir/types";
import type { QuestEvent } from "../game-files/types";
import { notebookLoaded, noteSet, photoAdded, photoRemoved, photoRestored } from "../notebook/notebookSlice";
import { emptyNotebook, type Photo } from "../notebook/types";
import { draftSet, pinDeleted, pinRestored, pinSaved, pinsLoaded } from "../pins/pinsSlice";
import { defaultLook, type OwnPin } from "../pins/types";
import { logEventsReceived, trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { questViewChanged, viewsLoaded } from "../views/viewsSlice";
import type MapTab from "../map/MapTab";
import type QuestsPage from "../quests/QuestsPage";
import DesktopApp from "./DesktopApp";
import { fetchQuests } from "../../features/quests/index.js";
import * as actualQuests from "../../features/quests/index.js" with { rstest: "importActual" };
import * as actualTraders from "../../features/traders/index.js" with { rstest: "importActual" };

type MapTabProps = React.ComponentProps<typeof MapTab>;
type QuestsPageProps = NonNullable<Parameters<typeof QuestsPage>[0]>;

// The Tauri boundary is faked at `invoke`, so the app's own bridge and persistence code run for real.
const tauri = rs.hoisted(() => ({
    invoke: undefined as unknown as (command: string, args?: Record<string, unknown>) => Promise<unknown>,
}));
const pages = rs.hoisted(() => ({
    firError: null as Error | null,
    // The props each page got, one entry per render.
    map: [] as MapTabProps[],
    quests: [] as QuestsPageProps[],
}));
rs.mock("@tauri-apps/api/core", () => ({
    invoke: (command: string, args?: Record<string, unknown>) => tauri.invoke(command, args),
}));
rs.mock("@tauri-apps/api/path", () => ({
    documentDir: async () => "C:\\Docs",
    join: async (...parts: string[]) => parts.join("\\"),
}));
// Pages and data hooks are not under test.
rs.mock("../map/MapTab", () => ({
    default: (props: MapTabProps) => {
        pages.map.push(props);
        return (
            <>
                <p>{`Map ${props.mapKey}, looking at ${props.focus?.objectiveId ?? "nothing"}`}</p>
                <button type="button" onClick={() => props.onOpenQuest("q7")}>
                    Quest of the pin
                </button>
                <button type="button" onClick={() => props.onShowPins([props.mapKey], "o-panel")}>
                    Pin in the panel
                </button>
            </>
        );
    },
}));
rs.mock("../quests/QuestsPage", () => ({
    default: (props: QuestsPageProps) => {
        pages.quests.push(props);
        return (
            <>
                <p>Quests page</p>
                <p>{`From the map: ${props.fromMap ?? "nothing"}`}</p>
                <p>{`From FIR items: ${props.fromFir ?? "nothing"}`}</p>
                <button type="button" onClick={() => props.onShowPins?.(["factory", "night-factory"], "o1")}>
                    Pin on Factory
                </button>
                <button type="button" onClick={() => props.onShowPins?.(["woods"], "o2")}>
                    Pin on Woods
                </button>
            </>
        );
    },
}));
rs.mock("../fir/FirPage", () => ({
    default: (props: { onOpenQuest?: (questId: string) => void }) => {
        if (pages.firError) throw pages.firError;
        return (
            <>
                <p>FIR page</p>
                <button type="button" onClick={() => props.onOpenQuest?.("q7")}>
                    Quest from FIR
                </button>
            </>
        );
    },
}));
rs.mock("../../features/quests/index.js", () => ({ ...actualQuests, default: () => ({}) }));
rs.mock("../../features/traders/index.js", () => ({ ...actualTraders, default: () => ({}) }));

const photo: Photo = {
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    place: { kind: "quest", questId: "q1" },
    placeName: "Debut",
    addedAt: 1765447200000,
};
const onlinePhoto: Photo = {
    ...photo,
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3302",
    address: "https://example.com/a.png",
    onlineOnly: true,
    addedAt: 1765447201000,
};

const ownPin = (id: string, name: string): OwnPin => ({
    id,
    map: "customs",
    name,
    floor: null,
    spot: { x: 12.5, z: -80 },
    ...defaultLook,
});

// A version 7 file with something in every part, including the new ones.
const stored: PersistedFile = {
    settings: { logsDir: "D:\\Logs", screenshotsDir: "E:\\Shots" },
    tracker: {
        ...emptyTrackerData,
        faction: "BEAR",
        tracked: ["q1"],
        groups: { labels: [{ id: "g1", name: "Keys" }], assigned: { q1: ["g1"] } },
    },
    fir: { ...emptyFirData, owned: { r: 2 }, categories: { labels: [{ id: "c1", name: "Ammo" }], assigned: {} } },
    views: {
        quests: { ...defaultViews.quests, groupBy: "group", map: "customs", collapsed: ["map:woods"] },
        graph: { open: false, height: 250 },
        fir: { groupBy: "custom", split: "category", hidden: [], collapsed: ["cat:keys"] },
        map: { panelOpen: false, collapsed: ["layers"] },
    },
    notes: { q1: "Bring the **key**" },
    photos: [photo, onlinePhoto],
    pins: [ownPin("own-1", "Sniper rock"), ownPin("own-2", "Stash")],
};
const replacement: PersistedFile = {
    ...stored,
    settings: { logsDir: "F:\\Other", screenshotsDir: null },
    views: {
        quests: { ...defaultViews.quests, groupBy: "trader", trader: "t1" },
        graph: { open: true, height: 500 },
        fir: { groupBy: "origin", split: "origin", hidden: ["custom:none"], collapsed: [] },
        map: { panelOpen: true, collapsed: [] },
    },
    notes: { q2: "Another computer's" },
    photos: [],
    pins: [ownPin("own-9", "Elsewhere")],
};

let saved: string[];
let exported: string[];

beforeEach(() => {
    // The store is shared between tests: start each one from empty progress.
    desktopStore.dispatch(trackerLoaded(emptyTrackerData));
    desktopStore.dispatch(firLoaded(emptyFirData));
    desktopStore.dispatch(viewsLoaded(defaultViews));
    desktopStore.dispatch(notebookLoaded(emptyNotebook));
    desktopStore.dispatch(pinsLoaded([]));
    saved = [];
    exported = [];
    tauri.invoke = async (command, args) => {
        switch (command) {
            case "load_state":
                return serializePersisted(stored);
            case "save_state":
                saved.push(String(args?.contents));
                return undefined;
            case "export_progress":
                exported.push(String(args?.contents));
                return { path: "C:\\Users\\me\\Downloads\\backup.zip", missing: 0 };
            case "list_dir":
            case "list_files":
                return [];
            case "read_appended":
                return { text: "", nextOffset: 0 };
            default:
                return undefined;
        }
    };
});

afterEach(() => {
    cleanup();
    pages.firError = null;
    pages.map = [];
    pages.quests = [];
});

async function renderApp(
    entry: string | { pathname: string; state: unknown } = "/map/customs",
    store: typeof desktopStore = desktopStore,
) {
    render(
        <Provider store={store}>
            <MemoryRouter initialEntries={[entry]}>
                <DesktopApp />
            </MemoryRouter>
        </Provider>,
    );
    // The tracker part of the file is read together with the views.
    await waitFor(() => expect(store.getState().tracker.data.tracked).toEqual(["q1"]));
}

// Waits inside act: the app's own timers and fades update it meanwhile.
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

// What Rust answers once the player picked a file. Its photos are null for a .json.
const pickedFile = (file: PersistedFile, photos: Photo[] | null) => ({
    progress: serializePersisted(file),
    photos: photos?.map((each) => `${each.id}.webp`) ?? null,
});

// Opens the settings and picks a .json.
async function pickJson(file: PersistedFile) {
    const original = tauri.invoke;
    tauri.invoke = (command, args) =>
        command === "pick_progress_file" ? Promise.resolve(pickedFile(file, null)) : original(command, args);
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Import progress file…" }));
}

const lastSaved = () => JSON.parse(saved[saved.length - 1]);

test("the saved views, tracked quests, groups, categories, notes, photos and pins are loaded into the store", async () => {
    await renderApp();
    await waitFor(() => expect(desktopStore.getState().views.data).toEqual(stored.views));
    const state = desktopStore.getState();
    expect(state.tracker.data.tracked).toEqual(["q1"]);
    expect(state.tracker.data.groups).toEqual(stored.tracker.groups);
    expect(state.fir.data.categories).toEqual(stored.fir.categories);
    expect(state.notebook.data).toEqual({ notes: stored.notes, photos: stored.photos });
    expect(state.pins).toEqual({ data: stored.pins, loaded: true, drafts: {}, removed: null });
});

test("a change of view is saved with everything else", async () => {
    await renderApp();
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(lastSaved().views).toEqual(stored.views);
    const before = saved.length;
    act(() => {
        desktopStore.dispatch(questViewChanged({ groupBy: "trader", trader: "t9" }));
    });
    await waitFor(() => expect(saved.length).toBeGreaterThan(before), { timeout: 3000 });
    const file = lastSaved();
    expect(file.version).toBe(7);
    expect(file.pins).toEqual(stored.pins);
    expect(file.views.quests).toMatchObject({ groupBy: "trader", trader: "t9", map: "customs" });
    expect(file.tracker.tracked).toEqual(["q1"]);
    expect(file.fir.categories).toEqual(stored.fir.categories);
});

// Proves the canSave guard: the store here is already marked loaded, so only the app's own
// "file not read yet" state holds the save back.
test("nothing is saved before the progress file was read", async () => {
    let release: (text: string) => void = () => {};
    const slow = new Promise<string>((resolve) => (release = resolve));
    const original = tauri.invoke;
    tauri.invoke = (command, args) => (command === "load_state" ? slow : original(command, args));
    render(
        <Provider store={desktopStore}>
            <MemoryRouter initialEntries={["/map/customs"]}>
                <DesktopApp />
            </MemoryRouter>
        </Provider>,
    );
    await pause(800);
    expect(saved).toEqual([]);
    release(serializePersisted(stored));
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 3000 });
});

test("the export carries the views and own pins", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Export progress" }));
    await waitFor(() => expect(exported.length).toBe(1));
    const file = JSON.parse(exported[0]);
    expect(file.views).toEqual(stored.views);
    expect(file.pins).toEqual(stored.pins);
    expect(file.tracker.tracked).toEqual(["q1"]);
    expect(file.fir.categories).toEqual(stored.fir.categories);
});

test("replacing progress replaces the views, notes, photos and own pins too", async () => {
    await renderApp();
    const draft = { pin: stored.pins[0], isNew: false, kept: { line: [], area: [], radius: null }, drawing: null };
    act(() => void desktopStore.dispatch(draftSet({ map: "customs", draft })));
    await pickJson(replacement);
    fireEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await screen.findByText(/^Replaced\./);
    expect(desktopStore.getState().views.data).toEqual(replacement.views);
    expect(desktopStore.getState().notebook.data).toEqual({ notes: replacement.notes, photos: [] });
    // The backup of what was replaced still has the old ones.
    expect(JSON.parse(exported[0])).toMatchObject({
        views: stored.views,
        notes: stored.notes,
        photos: stored.photos,
        pins: stored.pins,
    });
    // A draft of a pin that is gone could be saved again.
    expect(desktopStore.getState().pins).toMatchObject({ data: replacement.pins, drafts: {} });
    await waitFor(() => expect(lastSaved().views).toEqual(replacement.views), { timeout: 3000 });
    expect(lastSaved()).toMatchObject({ notes: replacement.notes, photos: [], pins: replacement.pins });
});

const BAK = "The previous copy may be in progress.json.bak in the app's data folder.";
const NEWER = "progress.json was made by a newer version of the app. Update the app; nothing will be saved until then.";
const damaged = (reason: string) =>
    `Could not use progress.json: ${reason} Nothing will be saved until this is fixed. ${BAK}`;
const unreadable: [string, string | Error, string][] = [
    ["empty text", "", damaged("Not a JSON file.")],
    ["blank text", "  \n", damaged("Not a JSON file.")],
    ["invalid JSON", "garbage", damaged("Not a JSON file.")],
    ["a value that is not an object", "[]", damaged("Not a progress file from this app.")],
    ["a newer version", serializePersisted(stored).replace('"version": 7', '"version": 8'), NEWER],
    [
        "a failed read",
        new Error("access denied"),
        "progress.json could not be read: access denied. Nothing will be saved. Try restarting the app.",
    ],
];

for (const [name, content, message] of unreadable) {
    test(`an unreadable progress file (${name}) is never overwritten`, async () => {
        const original = tauri.invoke;
        tauri.invoke = (command, args) => {
            if (command !== "load_state") return original(command, args);
            return content instanceof Error ? Promise.reject(content) : Promise.resolve(content);
        };
        render(
            <Provider store={desktopStore}>
                <MemoryRouter initialEntries={["/map/customs"]}>
                    <DesktopApp />
                </MemoryRouter>
            </Provider>,
        );
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe(message);
        await pause(900);
        expect(saved).toEqual([]);
        act(() => {
            desktopStore.dispatch(questViewChanged({ groupBy: "trader" }));
        });
        await pause(900);
        expect(saved).toEqual([]);
        // Later log status updates don't replace the message.
        expect(screen.getByRole("alert").textContent).toBe(message);
    });
}

test("replacing progress while saving is off says it is not saved", async () => {
    const original = tauri.invoke;
    tauri.invoke = (command, args) => (command === "load_state" ? Promise.resolve("garbage") : original(command, args));
    render(
        <Provider store={desktopStore}>
            <MemoryRouter initialEntries={["/map/customs"]}>
                <DesktopApp />
            </MemoryRouter>
        </Provider>,
    );
    await screen.findByRole("alert");
    await pickJson(replacement);
    expect((await screen.findByText(/^Replace all progress with this file\?/)).textContent).toContain(
        "progress.json could not be read when the app started",
    );
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect((await screen.findByText(/^Replaced, but not saved/)).textContent).toContain("not saved");
    await pause(900);
    expect(saved).toEqual([]);
});

test("a failed save shows in the banner and goes away when a later save works", async () => {
    let fail = true;
    const original = tauri.invoke;
    tauri.invoke = (command, args) =>
        command === "save_state" && fail ? Promise.reject(new Error("disk full")) : original(command, args);
    await renderApp();
    expect((await screen.findByRole("alert", {}, { timeout: 3000 })).textContent).toBe("Progress not saved: disk full");
    fail = false;
    act(() => {
        desktopStore.dispatch(questViewChanged({ groupBy: "trader" }));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull(), { timeout: 3000 });
});

test("an error in one tab leaves the bar and the other tabs working", async () => {
    // React reports the caught error on the console.
    const log = rs.spyOn(console, "error").mockImplementation(() => {});
    try {
        await renderApp();
        pages.firError = new Error("boom");
        fireEvent.click(screen.getByRole("button", { name: "FIR items" }));
        expect(
            await screen.findByText("This tab stopped working: boom. Open another tab, or restart the app."),
        ).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Quests" }));
        expect(await screen.findByText("Quests page")).toBeTruthy();
        expect(screen.queryByText(/This tab stopped working/)).toBeNull();

        pages.firError = null;
        fireEvent.click(screen.getByRole("button", { name: "FIR items" }));
        expect(await screen.findByText("FIR page")).toBeTruthy();
    } finally {
        log.mockRestore();
    }
});

test("progress is still saved after a tab stopped working", async () => {
    const log = rs.spyOn(console, "error").mockImplementation(() => {});
    try {
        await renderApp();
        pages.firError = new Error("boom");
        fireEvent.click(screen.getByRole("button", { name: "FIR items" }));
        await screen.findByText(/This tab stopped working/);
        act(() => {
            desktopStore.dispatch(questViewChanged({ trader: "t-after" }));
        });
        await waitFor(() => expect(lastSaved().views.quests.trader).toBe("t-after"), { timeout: 3000 });
    } finally {
        log.mockRestore();
    }
});

// The map page takes the height of the first .navigation element off the window's height.
test("the banner is part of the bar the map page measures", async () => {
    const original = tauri.invoke;
    tauri.invoke = (command, args) => (command === "load_state" ? Promise.resolve("garbage") : original(command, args));
    render(
        <Provider store={desktopStore}>
            <MemoryRouter initialEntries={["/map/customs"]}>
                <DesktopApp />
            </MemoryRouter>
        </Provider>,
    );
    const banner = await screen.findByRole("alert");
    const bar = document.querySelector(".navigation");
    expect(bar?.contains(banner)).toBe(true);
    expect(bar?.contains(screen.getByRole("button", { name: "Map" }))).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--desktop-bar-height")).not.toBe("");
});

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const lastFocus = () => pages.map[pages.map.length - 1].focus;
const mapShows = (key: string, objectiveId: string) => screen.findByText(`Map ${key}, looking at ${objectiveId}`);

test("a quest's pin opens its map, keeping the variant last shown", async () => {
    await renderApp("/map/night-factory");
    await mapShows("night-factory", "nothing");
    click("Quests");
    await screen.findByText("Quests page");
    click("Pin on Factory");
    await mapShows("night-factory", "o1");
    const first = lastFocus()?.token;

    click("Quests");
    await screen.findByText("Quests page");
    click("Pin on Woods");
    await mapShows("woods", "o2");
    click("Quests");
    await screen.findByText("Quests page");
    click("Pin on Factory");
    await mapShows("factory", "o1");
    const second = lastFocus()?.token;
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);

    // The tab and the map list go there without a pin to look at.
    click("Map");
    await mapShows("factory", "nothing");
});

test("asking for the same pin again makes a new token on the same map", async () => {
    await renderApp();
    await mapShows("customs", "nothing");
    click("Pin in the panel");
    await mapShows("customs", "o-panel");
    const first = lastFocus()?.token;
    click("Pin in the panel");
    await waitFor(() => expect(lastFocus()?.token).not.toBe(first));
    expect(lastFocus()?.objectiveId).toBe("o-panel");
});

test("a pin's quest opens the Quests tab on it", async () => {
    await renderApp();
    await mapShows("customs", "nothing");
    click("Quest of the pin");
    expect(await screen.findByText("From the map: q7")).toBeTruthy();
});

test("the Quests tab button opens it without that quest", async () => {
    await renderApp();
    await mapShows("customs", "nothing");
    click("Quest of the pin");
    await screen.findByText("From the map: q7");
    click("Quests");
    expect(await screen.findByText("From the map: nothing")).toBeTruthy();
});

test("a quest from the FIR page opens the Quests tab on it, graph open", async () => {
    await renderApp("/fir");
    await screen.findByText("FIR page");
    expect(desktopStore.getState().views.data.graph.open).toBe(false);
    click("Quest from FIR");
    expect(await screen.findByText("From FIR items: q7")).toBeTruthy();
    expect(screen.getByText("From the map: nothing")).toBeTruthy();
    expect(desktopStore.getState().views.data.graph.open).toBe(true);
});

const strangeStates: unknown[] = [null, "text", 7, [], { focusObjective: 3, fromMap: {} }, { other: "x" }];

for (const state of strangeStates) {
    test(`router state that isn't the app's is ignored: ${JSON.stringify(state)}`, async () => {
        await renderApp({ pathname: "/map/customs", state });
        await mapShows("customs", "nothing");
        cleanup();
        await renderApp({ pathname: "/quests", state });
        expect(await screen.findByText("From the map: nothing")).toBeTruthy();
    });
}

// A game folder with one session, whose log and screenshots the test fills while the app runs.
function fakeGame() {
    const session = "log_2026.12.12_8-00-00_1.3.5.1.48982";
    const game = { log: "", shots: [] as { name: string; modified: number }[] };
    const original = tauri.invoke;
    tauri.invoke = async (command, args) => {
        const path = String(args?.path);
        if (command === "list_dir" && path === "D:\\Logs") return [session];
        if (command === "list_dir" && path.endsWith(session)) return [`${session.slice(4)} application_000.log`];
        if (command === "list_files") return [...game.shots];
        if (command === "read_appended") {
            return { text: game.log.slice(Number(args?.offset)), nextOffset: game.log.length };
        }
        return original(command, args);
    };
    const raid = (time: string, bundle: string) => {
        const head = `2026-12-12 ${time}.000|1.3.5.1.48982|Info|application|`;
        game.log += `${head}scene preset path:maps/${bundle}.bundle rcid=<x>\n`;
    };
    const shot = (x: number, time: string) => {
        game.shots.push({
            name: `2026-12-12[10-05]_${x}.00, 0.00, 0.00_0.0, 0.0, 0.0, 1.0 (0).png`,
            modified: Date.parse(`2026-12-12T${time}.000`),
        });
    };
    return { raid, shot };
}
const playerX = () => desktopStore.getState().settings.playerPosition?.position.x;
const slow = { timeout: 4000 }; // the folders are read every 2 seconds

test("a raid starting moves to its map and drops the pin being looked at", async () => {
    const { raid } = fakeGame();
    await renderApp();
    await mapShows("customs", "nothing");
    click("Pin in the panel");
    await mapShows("customs", "o-panel");
    raid("10:00:00", "woods_preset");
    expect(await screen.findByText("Map woods, looking at nothing", {}, slow)).toBeTruthy();
});

test("a raid and screenshots on the map being looked at keep the pin", async () => {
    const { raid, shot } = fakeGame();
    await renderApp();
    await mapShows("customs", "nothing");
    click("Pin in the panel");
    await mapShows("customs", "o-panel");
    raid("10:00:00", "customs_preset");
    shot(1, "10:05:00");
    await waitFor(() => expect(playerX()).toBe(1), slow);
    await pause(50);
    expect(screen.getByText("Map customs, looking at o-panel")).toBeTruthy();
    shot(2, "10:05:10");
    await waitFor(() => expect(playerX()).toBe(2), slow);
    await pause(50);
    expect(screen.getByText("Map customs, looking at o-panel")).toBeTruthy();
}, 15000);

test("a raid and a screenshot open the map from another tab", async () => {
    const { raid, shot } = fakeGame();
    await renderApp();
    await mapShows("customs", "nothing");
    click("Quests");
    await screen.findByText("Quests page");
    raid("10:00:00", "customs_preset");
    expect(await screen.findByText("Map customs, looking at nothing", {}, slow)).toBeTruthy();
    click("FIR items");
    await screen.findByText("FIR page");
    shot(1, "10:05:00");
    expect(await screen.findByText("Map customs, looking at nothing", {}, slow)).toBeTruthy();
}, 15000);

test("the pages get the same callbacks on every render", async () => {
    await renderApp();
    await mapShows("customs", "nothing");
    click("Pin in the panel");
    await mapShows("customs", "o-panel");
    click("Quests");
    await screen.findByText("Quests page");
    click("Map");
    await mapShows("customs", "nothing");
    expect(new Set(pages.map.map((props) => props.onShowPins)).size).toBe(1);
    expect(new Set(pages.map.map((props) => props.onOpenQuest)).size).toBe(1);
    expect(pages.quests[0].onShowPins).toBe(pages.map[0].onShowPins);
});

test("typing a note doesn't render the app", async () => {
    await renderApp("/quests");
    await screen.findByText("Quests page");
    await waitFor(() => expect(lastSaved().notes).toEqual(stored.notes), { timeout: 3000 });
    const renders = pages.quests.length;
    act(() => {
        desktopStore.dispatch(noteSet({ questId: "q5", text: "B" }));
    });
    act(() => {
        desktopStore.dispatch(noteSet({ questId: "q5", text: "Bo" }));
    });
    await waitFor(() => expect(lastSaved().notes).toEqual({ ...stored.notes, q5: "Bo" }), { timeout: 3000 });
    expect(pages.quests.length).toBe(renders);
    expect(lastSaved()).toMatchObject({ views: stored.views, photos: stored.photos });
});

test("a settings change and a note made together are saved in one write", async () => {
    await renderApp();
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.change(await screen.findByLabelText("Game logs folder"), { target: { value: "G:\\Logs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    act(() => {
        desktopStore.dispatch(noteSet({ questId: "q5", text: "B" }));
    });
    await waitFor(() => expect(saved.length).toBe(2), { timeout: 3000 });
    expect(lastSaved()).toMatchObject({ settings: { logsDir: "G:\\Logs" }, notes: { ...stored.notes, q5: "B" } });
    await pause(700);
    expect(saved.length).toBe(2);
});

test("photos are allowed only after the old files were cleaned", async () => {
    const commands: string[] = [];
    let cleaned: () => void = () => {};
    const original = tauri.invoke;
    tauri.invoke = (command, args) => {
        commands.push(command);
        return command === "clean_photos"
            ? new Promise<void>((resolve) => (cleaned = resolve))
            : original(command, args);
    };
    const store = createDesktopStore();
    await renderApp("/map/customs", store);
    await waitFor(() => expect(commands).toContain("clean_photos"));
    expect(commands.indexOf("clean_photos")).toBeGreaterThan(commands.indexOf("load_state"));
    // The rest of the progress doesn't wait for the cleaning.
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(store.getState().notebook.canAddPhotos).toBe(false);
    cleaned();
    await waitFor(() => expect(store.getState().notebook.canAddPhotos).toBe(true));
    await pause(700);
    expect(saved.length).toBe(1);
});

test("photos are allowed when the cleaning fails", async () => {
    const log = rs.spyOn(console, "error").mockImplementation(() => {});
    try {
        const original = tauri.invoke;
        tauri.invoke = (command, args) =>
            command === "clean_photos" ? Promise.reject("file in use") : original(command, args);
        const store = createDesktopStore();
        await renderApp("/map/customs", store);
        await waitFor(() => expect(store.getState().notebook.canAddPhotos).toBe(true));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(log.mock.calls.flat().join(" ")).toContain("file in use");
    } finally {
        log.mockRestore();
    }
});

// A photo added meanwhile may not be in progress.json yet, so cleaning again could delete its file.
test("an app mounted again doesn't clean while photos can be added", async () => {
    let cleanings = 0;
    const original = tauri.invoke;
    tauri.invoke = (command, args) => {
        cleanings += command === "clean_photos" ? 1 : 0;
        return original(command, args);
    };
    const store = createDesktopStore();
    await renderApp("/map/customs", store);
    await waitFor(() => expect(store.getState().notebook.canAddPhotos).toBe(true));
    cleanup();
    await renderApp("/map/customs", store);
    await waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(cleanings).toBe(1);
});

const failedLoads: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
    ["the read fails", () => Promise.reject("access denied"), () => Promise.resolve()],
    ["the file is damaged", () => Promise.resolve("garbage"), () => Promise.resolve()],
    ["the old file can't be kept", () => Promise.resolve('{"version":4}'), () => Promise.reject("disk full")],
];

for (const [name, load, keep] of failedLoads) {
    test(`photos stay off when the progress can't be read: ${name}`, async () => {
        const commands: string[] = [];
        const original = tauri.invoke;
        tauri.invoke = (command, args) => {
            commands.push(command);
            if (command === "load_state") return load();
            return command === "keep_old_progress" ? keep() : original(command, args);
        };
        const store = createDesktopStore();
        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={["/map/customs"]}>
                    <DesktopApp />
                </MemoryRouter>
            </Provider>,
        );
        await screen.findByRole("alert");
        act(() => {
            store.dispatch(noteSet({ questId: "q1", text: "x" }));
        });
        await pause(800);
        expect(store.getState().notebook).toMatchObject({ loaded: false, canAddPhotos: false });
        expect(commands).not.toContain("clean_photos");
        expect(saved).toEqual([]);
    });
}

test("the version 4 file is kept before the first save, effects running twice included", async () => {
    const commands: string[] = [];
    const original = tauri.invoke;
    tauri.invoke = (command, args) => {
        commands.push(command);
        return command === "load_state"
            ? Promise.resolve(serializePersisted(stored).replace('"version": 7', '"version": 4'))
            : original(command, args);
    };
    const store = createDesktopStore();
    render(
        <StrictMode>
            <Provider store={store}>
                <MemoryRouter initialEntries={["/map/customs"]}>
                    <DesktopApp />
                </MemoryRouter>
            </Provider>
        </StrictMode>,
    );
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(commands.lastIndexOf("keep_old_progress")).toBeGreaterThan(-1);
    expect(commands.lastIndexOf("keep_old_progress")).toBeLessThan(commands.indexOf("save_state"));
    // Only the effects that stayed clean, and they allow the photos.
    expect(commands.filter((command) => command === "clean_photos")).toHaveLength(1);
    expect(store.getState().notebook.canAddPhotos).toBe(true);
    await pause(700);
    expect(saved.length).toBe(1);
});

test("the export names the photos that have files", async () => {
    let args: Record<string, unknown> | undefined;
    const original = tauri.invoke;
    tauri.invoke = (command, given) => {
        if (command === "export_progress") {
            args = given;
        }
        return original(command, given);
    };
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    // Typed after the app's last render: the export must have it all the same.
    act(() => {
        desktopStore.dispatch(noteSet({ questId: "q5", text: "late" }));
    });
    fireEvent.click(await screen.findByRole("button", { name: "Export progress" }));
    expect(await screen.findByText("Saved to C:\\Users\\me\\Downloads\\backup.zip.")).toBeTruthy();
    expect(args?.fileName).toMatch(/^tarkov-companion-progress-\d{4}-\d\d-\d\d\.zip$/);
    expect(args?.photos).toEqual([`${photo.id}.webp`]);
    const file = JSON.parse(String(args?.contents));
    // The online only one is listed, it just has no file to bring.
    expect(file.photos).toEqual(stored.photos);
    expect(file.notes).toEqual({ ...stored.notes, q5: "late" });
});

const newPhoto: Photo = { ...photo, id: "3f2504e0-4f89-41d3-9a0c-0305e82c3309" };

// The app with the settings open and an export of another computer picked. `importPhotos` answers
// the call that brings its photos in.
async function pickArchive(store: typeof desktopStore, importPhotos: () => Promise<unknown>, photos = [newPhoto]) {
    const calls: { command: string; args: unknown }[] = [];
    const original = tauri.invoke;
    tauri.invoke = (command, args) => {
        calls.push({ command, args });
        if (command === "pick_progress_file") {
            return Promise.resolve(pickedFile({ ...replacement, photos }, photos));
        }
        return command === "import_photos" ? importPhotos() : original(command, args);
    };
    await renderApp("/map/customs", store);
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Import progress file…" }));
    await screen.findByText(/^Replace all progress with this file\?/);
    return calls;
}
const replaceButton = () => screen.getByRole("button", { name: "Replace" }) as HTMLButtonElement;

test("an archive's photos are in place before its progress", async () => {
    const store = createDesktopStore();
    let photosIn: () => void = () => {};
    const calls = await pickArchive(store, () => new Promise<void>((resolve) => (photosIn = resolve)));
    await waitFor(() => expect(replaceButton().disabled).toBe(false));
    fireEvent.click(replaceButton());
    await waitFor(() => expect(calls.map((call) => call.command)).toContain("import_photos"));
    const commands = calls.map((call) => call.command);
    expect(commands.indexOf("export_progress")).toBeGreaterThan(-1);
    expect(commands.indexOf("export_progress")).toBeLessThan(commands.indexOf("import_photos"));
    // Rust keeps the picked file itself.
    expect(calls.find((call) => call.command === "import_photos")?.args).toBeUndefined();
    expect(store.getState().notebook.data.photos).toEqual(stored.photos);
    expect(store.getState().views.data).toEqual(stored.views);
    photosIn();
    await screen.findByText(/^Replaced\./);
    expect(store.getState().notebook.data).toEqual({ notes: replacement.notes, photos: [newPhoto] });
    await waitFor(() => expect(lastSaved()).toMatchObject({ photos: [newPhoto] }), { timeout: 3000 });
});

test("photos that can't come in leave the progress as it was", async () => {
    const store = createDesktopStore();
    await pickArchive(store, () => Promise.reject("damaged-photo"));
    await waitFor(() => expect(replaceButton().disabled).toBe(false));
    const before = store.getState();
    fireEvent.click(replaceButton());
    expect(
        await screen.findByText(
            "The photos could not be brought in, nothing was replaced: A photo in the file is damaged.",
        ),
    ).toBeTruthy();
    const { tracker, fir, views, notebook, pins } = store.getState();
    expect({ tracker, fir, views, notebook, pins }).toEqual({
        tracker: before.tracker,
        fir: before.fir,
        views: before.views,
        notebook: before.notebook,
        pins: before.pins,
    });
});

// Replaces with an archive that lists `photos`, while `meanwhile` happens: after the backup, before
// its photos are in.
async function replaceWhile(
    store: typeof desktopStore,
    meanwhile: () => void,
    { photos, before }: { photos?: Photo[]; before?: () => void } = {},
) {
    let photosIn: () => void = () => {};
    const importing = rs.fn(() => new Promise<void>((resolve) => (photosIn = resolve)));
    await pickArchive(store, importing, photos);
    await waitFor(() => expect(replaceButton().disabled).toBe(false));
    act(() => before?.());
    fireEvent.click(replaceButton());
    await waitFor(() => expect(importing).toHaveBeenCalled());
    act(meanwhile);
    photosIn();
    await screen.findByText(/^Replaced\./);
}
const backupPhotos = () => JSON.parse(exported[0]).photos;

test("a photo that arrives while Replace runs goes into the new progress", async () => {
    const store = createDesktopStore();
    const late: Photo = { ...photo, id: "3f2504e0-4f89-41d3-9a0c-0305e82c3300", addedAt: newPhoto.addedAt - 1 };
    await replaceWhile(store, () => store.dispatch(photoAdded(late)));
    expect(backupPhotos()).toEqual(stored.photos);
    // Those of the backup are not carried over.
    expect(store.getState().notebook.data.photos).toEqual([late, newPhoto]);
    await waitFor(() => expect(lastSaved()).toMatchObject({ photos: [late, newPhoto] }), { timeout: 3000 });
});

test("a photo brought back by Undo while Replace runs goes into the new progress", async () => {
    const store = createDesktopStore();
    await replaceWhile(store, () => store.dispatch(photoRestored()), {
        before: () => store.dispatch(photoRemoved(photo.id)),
    });
    expect(backupPhotos()).toEqual([onlinePhoto]);
    expect(store.getState().notebook.data.photos).toEqual([photo, newPhoto]);
});

test("a photo that arrives while Replace runs and is in the file is there once", async () => {
    const store = createDesktopStore();
    await replaceWhile(store, () => store.dispatch(photoRestored()), {
        photos: [photo, newPhoto],
        before: () => store.dispatch(photoRemoved(photo.id)),
    });
    expect(store.getState().notebook.data.photos).toEqual([photo, newPhoto]);
});

test("a pin brought back by Undo while Replace runs goes into the new progress", async () => {
    const store = createDesktopStore();
    await replaceWhile(store, () => store.dispatch(pinRestored()), {
        before: () => store.dispatch(pinDeleted("own-1")),
    });
    expect(JSON.parse(exported[0]).pins).toEqual([stored.pins[1]]);
    expect(store.getState().pins.data).toEqual([...replacement.pins, stored.pins[0]]);
    await waitFor(() => expect(lastSaved()).toMatchObject({ pins: [...replacement.pins, stored.pins[0]] }), {
        timeout: 3000,
    });
});

test("a pin that arrives while Replace runs and is in the file is there once, as in the file", async () => {
    const store = createDesktopStore();
    await replaceWhile(store, () => store.dispatch(pinSaved({ ...replacement.pins[0], name: "Other" })));
    expect(store.getState().pins.data).toEqual(replacement.pins);
});

test("a log event that arrives while Replace runs is kept", async () => {
    const store = createDesktopStore();
    const event: QuestEvent = { type: "questAccepted", taskId: "q1", at: 1765447300000 };
    await replaceWhile(store, () => store.dispatch(logEventsReceived([event])));
    expect(store.getState().tracker.data.events).toContainEqual(event);
});

test("the prompt's count follows a photo removed and brought back, without rendering the app", async () => {
    const store = createDesktopStore();
    await pickArchive(store, async () => undefined);
    await waitFor(() => expect(replaceButton().disabled).toBe(false));
    const prompt = () => screen.getByText(/^Replace all progress with this file\?/).textContent;
    const renders = pages.map.length;
    expect(prompt()).toContain("1 note, 2 photos) is exported");
    act(() => void store.dispatch(photoRemoved(photo.id)));
    expect(prompt()).toContain("1 note, 1 photo) is exported");
    act(() => void store.dispatch(photoRestored()));
    expect(prompt()).toContain("1 note, 2 photos) is exported");
    act(() => void store.dispatch(noteSet({ questId: "q5", text: "B" })));
    expect(prompt()).toContain("2 notes, 2 photos) is exported");
    expect(pages.map.length).toBe(renders);
});

// The cleaning would delete the photos just brought in: no saved progress lists them yet.
test("Replace waits for the cleaning of old photo files", async () => {
    const store = createDesktopStore();
    let cleaned: () => void = () => {};
    const original = tauri.invoke;
    tauri.invoke = (command, args) =>
        command === "clean_photos" ? new Promise<void>((resolve) => (cleaned = resolve)) : original(command, args);
    await pickArchive(store, async () => undefined);
    expect(replaceButton().disabled).toBe(true);
    expect(screen.getByText(/The app is still starting: wait a moment to replace\./)).toBeTruthy();
    cleaned();
    await waitFor(() => expect(replaceButton().disabled).toBe(false));
    expect(screen.queryByText(/still starting/)).toBeNull();
});

test("Undo is still there on another tab", async () => {
    await renderApp("/quests");
    await screen.findByText("Quests page");
    act(() => {
        desktopStore.dispatch(photoRemoved(photo.id));
    });
    expect(screen.getByText("Photo removed")).toBeTruthy();
    click("FIR items");
    await screen.findByText("FIR page");
    click("Undo");
    expect(desktopStore.getState().notebook.data.photos).toEqual(stored.photos);
});

test("a deleted pin can be brought back from another tab", async () => {
    await renderApp("/quests");
    await screen.findByText("Quests page");
    act(() => {
        desktopStore.dispatch(pinDeleted("own-1"));
    });
    expect(screen.getByText("Pin deleted")).toBeTruthy();
    click("FIR items");
    await screen.findByText("FIR page");
    click("Undo");
    expect(desktopStore.getState().pins.data.map(({ id }) => id)).toContain("own-1");
});

test("photos without a place are listed in the settings", async () => {
    const quest = { id: "other", factionName: "Any", taskRequirements: [], failConditions: [], objectives: [] };
    const store = createDesktopStore();
    store.dispatch({
        type: fetchQuests.fulfilled.type,
        payload: { tasks: [quest], achievements: [], prestige: [] },
    });
    await renderApp("/map/customs", store);
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    expect(await screen.findByText("Photos without a place (2)")).toBeTruthy();
});
