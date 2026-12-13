import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";

import { serializePersisted, type PersistedFile } from "../persistence";
import desktopStore from "../store";
import { firLoaded } from "../fir/firSlice";
import { emptyFirData } from "../fir/types";
import { trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { questViewChanged, viewsLoaded } from "../views/viewsSlice";
import type MapTab from "../map/MapTab";
import type QuestsPage from "../quests/QuestsPage";
import DesktopApp from "./DesktopApp";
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
    default: () => {
        if (pages.firError) throw pages.firError;
        return <p>FIR page</p>;
    },
}));
rs.mock("../../features/quests/index.js", () => ({ ...actualQuests, default: () => ({}) }));
rs.mock("../../features/traders/index.js", () => ({ ...actualTraders, default: () => ({}) }));

// A version 4 file with something in every part, including the new ones.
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
        fir: { groupBy: "custom", collapsed: ["cat:keys"] },
        map: { panelOpen: false, collapsed: ["layers"] },
    },
};
const replacement: PersistedFile = {
    ...stored,
    settings: { logsDir: "F:\\Other", screenshotsDir: null },
    views: {
        quests: { ...defaultViews.quests, groupBy: "trader", trader: "t1" },
        fir: { groupBy: "none", collapsed: [] },
        map: { panelOpen: true, collapsed: [] },
    },
};

let saved: string[];
let exported: string[];

beforeEach(() => {
    // The store is shared between tests: start each one from empty progress.
    desktopStore.dispatch(trackerLoaded(emptyTrackerData));
    desktopStore.dispatch(firLoaded(emptyFirData));
    desktopStore.dispatch(viewsLoaded(defaultViews));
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

async function renderApp(entry: string | { pathname: string; state: unknown } = "/map/customs") {
    render(
        <Provider store={desktopStore}>
            <MemoryRouter initialEntries={[entry]}>
                <DesktopApp />
            </MemoryRouter>
        </Provider>,
    );
    // The tracker part of the file is read together with the views.
    await waitFor(() => expect(desktopStore.getState().tracker.data.tracked).toEqual(["q1"]));
}

// Waits inside act: the app's own timers and fades update it meanwhile.
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const lastSaved = () => JSON.parse(saved[saved.length - 1]);

test("the saved views, tracked quests, groups and categories are loaded into the store", async () => {
    await renderApp();
    await waitFor(() => expect(desktopStore.getState().views.data).toEqual(stored.views));
    const state = desktopStore.getState();
    expect(state.tracker.data.tracked).toEqual(["q1"]);
    expect(state.tracker.data.groups).toEqual(stored.tracker.groups);
    expect(state.fir.data.categories).toEqual(stored.fir.categories);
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
    expect(file.version).toBe(4);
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

test("the export carries the views", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Export progress" }));
    await waitFor(() => expect(exported.length).toBe(1));
    const file = JSON.parse(exported[0]);
    expect(file.views).toEqual(stored.views);
    expect(file.tracker.tracked).toEqual(["q1"]);
    expect(file.fir.categories).toEqual(stored.fir.categories);
});

test("replacing progress replaces the views too", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    const input = (await screen.findByLabelText("Import progress file…")) as HTMLInputElement;
    const text = serializePersisted(replacement);
    const picked = Object.assign(new File([text], "progress.json"), { text: async () => text });
    fireEvent.change(input, { target: { files: [picked] } });
    fireEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await screen.findByText(/^Replaced\./);
    expect(desktopStore.getState().views.data).toEqual(replacement.views);
    // The backup of what was replaced still has the old views.
    expect(JSON.parse(exported[0]).views).toEqual(stored.views);
    await waitFor(() => expect(lastSaved().views).toEqual(replacement.views), { timeout: 3000 });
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
    ["a newer version", serializePersisted(stored).replace('"version": 4', '"version": 5'), NEWER],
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
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    const input = (await screen.findByLabelText("Import progress file…")) as HTMLInputElement;
    const text = serializePersisted(replacement);
    const picked = Object.assign(new File([text], "progress.json"), { text: async () => text });
    fireEvent.change(input, { target: { files: [picked] } });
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
