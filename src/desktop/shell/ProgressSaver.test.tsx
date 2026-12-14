import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, render } from "@testing-library/react";
import { Provider } from "react-redux";

import { firLoaded } from "../fir/firSlice";
import { emptyFirData } from "../fir/types";
import { notebookLoaded, noteSet } from "../notebook/notebookSlice";
import { emptyNotebook } from "../notebook/types";
import { draftSet, pinDeleted, pinRestored, pinSaved, pinsLoaded, removedPinForgotten } from "../pins/pinsSlice";
import { defaultLook, type Draft, type OwnPin } from "../pins/types";
import { createDesktopStore } from "../store";
import { trackerLoaded } from "../tracker/trackerSlice";
import { emptyTrackerData } from "../tracker/types";
import { defaultViews } from "../views/types";
import { viewsLoaded } from "../views/viewsSlice";
import ProgressSaver from "./ProgressSaver";

// Only the write itself, and the window closing, are faked.
const tauri = rs.hoisted(() => ({
    commands: [] as string[],
    saved: [] as { at: number; contents: string }[],
    error: null as string | null,
    close: null as (() => void) | null, // the window's ✕, while the app listens
}));
rs.mock("@tauri-apps/api/core", () => ({
    invoke: async (command: string, args: { contents: string }) => {
        tauri.commands.push(command);
        if (command === "save_state") {
            tauri.saved.push({ at: Date.now(), contents: args.contents });
            if (tauri.error) throw tauri.error;
        }
    },
}));
rs.mock("@tauri-apps/api/event", () => ({
    listen: async (event: string, listener: () => void) => {
        expect(event).toBe("closing");
        tauri.close = listener;
        return () => {
            tauri.close = null;
        };
    },
}));
rs.mock("@tauri-apps/api/path", () => ({ documentDir: async () => "", join: async () => "" }));

const settings = { logsDir: "D:\\Logs", screenshotsDir: null };

beforeEach(() => {
    rs.useFakeTimers();
    tauri.saved = [];
    tauri.error = null;
    tauri.commands = [];
});
afterEach(() => {
    cleanup();
    rs.useRealTimers();
});

const pass = (ms: number) => act(() => rs.advanceTimersByTimeAsync(ms));
const lastNotes = () => JSON.parse(tauri.saved[tauri.saved.length - 1].contents).notes;

// A saver that already wrote what was loaded; the times of `saved` count from here.
async function startSaver() {
    const store = createDesktopStore();
    store.dispatch(trackerLoaded(emptyTrackerData));
    store.dispatch(firLoaded(emptyFirData));
    store.dispatch(viewsLoaded(defaultViews));
    store.dispatch(notebookLoaded(emptyNotebook));
    store.dispatch(pinsLoaded([]));
    const onSaved = rs.fn();
    const onFailed = rs.fn();
    // New callbacks on every render, as the app gives them.
    const saver = () => (
        <Provider store={store}>
            <ProgressSaver
                canSave
                settings={settings}
                onSaved={() => onSaved()}
                onFailed={(error) => onFailed(error)}
            />
        </Provider>
    );
    const { rerender, unmount } = render(saver());
    await pass(500);
    expect(tauri.saved).toHaveLength(1);
    tauri.saved = [];
    tauri.commands = [];
    onSaved.mockClear();
    const start = Date.now();
    const type = (text: string) => act(() => void store.dispatch(noteSet({ questId: "q1", text })));
    return {
        store,
        type,
        onSaved,
        onFailed,
        unmount,
        rerender: () => rerender(saver()),
        times: () => tauri.saved.map(({ at }) => at - start),
    };
}

test("a single change is saved once, 500 ms later", async () => {
    const { type, onSaved, times } = await startSaver();
    // However long nothing changed, the wait is counted from the change.
    await pass(5000);
    type("a");
    await pass(499);
    expect(times()).toEqual([]);
    await pass(1);
    expect(times()).toEqual([5500]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    await pass(5000);
    expect(times()).toEqual([5500]);
});

test("typing without a pause is saved every 2 seconds", async () => {
    const { type, times } = await startSaver();
    let text = "";
    for (let at = 0; at < 3000; at += 300) {
        text += "x";
        type(text);
        await pass(300);
    }
    // The first at 0 and the first after that save, at 2100; the last letter came at 2700.
    expect(times()).toEqual([2000]);
    expect(lastNotes()).toEqual({ q1: "xxxxxxx" });
    await pass(5000);
    expect(times()).toEqual([2000, 3200]);
    expect(lastNotes()).toEqual({ q1: text });
});

test("a render of the app doesn't put the save off", async () => {
    const { type, rerender, times } = await startSaver();
    type("a");
    await pass(400);
    rerender();
    await pass(100);
    expect(times()).toEqual([500]);
});

const pin: OwnPin = {
    id: "own-1",
    map: "customs",
    name: "Sniper rock",
    floor: null,
    spot: { x: 12.5, z: -80 },
    ...defaultLook,
};
const draft: Draft = { pin, isNew: true, kept: { line: [], area: [], radius: null }, drawing: null };

test("nothing is saved while the pins aren't loaded", async () => {
    const store = createDesktopStore();
    store.dispatch(trackerLoaded(emptyTrackerData));
    store.dispatch(firLoaded(emptyFirData));
    store.dispatch(viewsLoaded(defaultViews));
    store.dispatch(notebookLoaded(emptyNotebook));
    render(
        <Provider store={store}>
            <ProgressSaver canSave settings={settings} onSaved={() => {}} onFailed={() => {}} />
        </Provider>,
    );
    await pass(5000);
    expect(tauri.saved).toEqual([]);
    act(() => void store.dispatch(pinsLoaded([pin])));
    await pass(500);
    expect(tauri.saved.map(({ contents }) => JSON.parse(contents).pins)).toEqual([[pin]]);
});

test("drafts are never written to the file", async () => {
    const { store, type, times } = await startSaver();
    act(() => void store.dispatch(draftSet({ map: "customs", draft })));
    await pass(5000);
    // Not even a write of the same: every step of a drag changes the draft.
    expect(times()).toEqual([]);
    type("a");
    await pass(500);
    expect(JSON.parse(tauri.saved[0].contents).pins).toEqual([]);
    expect(tauri.saved[0].contents).not.toContain("Sniper rock");
});

test("a pin is written when it is saved, deleted and brought back", async () => {
    const { store } = await startSaver();
    const written = async (action: Parameters<typeof store.dispatch>[0]) => {
        tauri.saved = [];
        act(() => void store.dispatch(action));
        await pass(3000);
        return tauri.saved.map(({ contents }) => JSON.parse(contents).pins);
    };
    expect(await written(pinSaved(pin))).toEqual([[pin]]);
    expect(await written(pinDeleted(pin.id))).toEqual([[]]);
    expect(await written(pinRestored())).toEqual([[pin]]);
    expect(await written(pinDeleted(pin.id))).toEqual([[]]);
    expect(await written(removedPinForgotten())).toEqual([]);
});

test("nothing is written after the saver is gone", async () => {
    const { type, unmount, times } = await startSaver();
    type("a");
    await pass(400);
    unmount();
    await pass(5000);
    expect(times()).toEqual([]);
});

test("a failed save is reported and the next change is saved as usual", async () => {
    const { type, onSaved, onFailed, times } = await startSaver();
    tauri.error = "disk full";
    type("a");
    await pass(500);
    expect(onFailed).toHaveBeenCalledWith("disk full");
    expect(onSaved).not.toHaveBeenCalled();
    tauri.error = null;
    await pass(3000);
    type("ab");
    await pass(500);
    expect(times()).toEqual([500, 4000]);
    expect(onSaved).toHaveBeenCalledTimes(1);
});

const close = async () => {
    act(() => void tauri.close?.());
    await pass(0);
};

test("closing the app writes the last change first, once", async () => {
    const { type, times } = await startSaver();
    type("a");
    await pass(100);
    await close();
    expect(tauri.commands).toEqual(["save_state", "close_window"]);
    expect(lastNotes()).toEqual({ q1: "a" });
    await pass(5000);
    expect(times()).toEqual([100]);
});

test("closing the app with nothing to write only closes it", async () => {
    await startSaver();
    await close();
    expect(tauri.commands).toEqual(["close_window"]);
});

test("the app closes even when the last change can't be written", async () => {
    const { type } = await startSaver();
    tauri.error = "disk full";
    type("a");
    await close();
    expect(tauri.commands).toEqual(["save_state", "close_window"]);
});

test("closing the app tries a change again that couldn't be written", async () => {
    const { type } = await startSaver();
    tauri.error = "file in use";
    type("a");
    await pass(500);
    tauri.error = null;
    await close();
    expect(tauri.commands).toEqual(["save_state", "save_state", "close_window"]);
    expect(lastNotes()).toEqual({ q1: "a" });
});
