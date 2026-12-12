import { expect, test } from "@rstest/core";

import { desktopReducer, initialDesktopState } from "./desktop-state";
import type { RaidMapLoaded } from "./game-files/types";

const event = (raw: string, mapKey: string | null, at: string): RaidMapLoaded => ({
    type: "raidMapLoaded",
    raw,
    mapKey,
    at,
});

const onReserve = desktopReducer(initialDesktopState, {
    type: "raidEvents",
    events: [event("rezerv_base_preset", "reserve", "2026-12-11T10:00:00.000")],
});

test("last known event wins", () => {
    const state = desktopReducer(initialDesktopState, {
        type: "raidEvents",
        events: [
            event("shopping_mall", "interchange", "2026-12-11T10:00:00.000"),
            event("city_preset", "streets-of-tarkov", "2026-12-11T11:00:00.000"),
        ],
    });
    expect(state.raid).toEqual({ mapKey: "streets-of-tarkov", raw: "city_preset", at: "2026-12-11T11:00:00.000" });
});

test("unknown map keeps current", () => {
    const state = desktopReducer(onReserve, {
        type: "raidEvents",
        events: [event("hideout_preset", null, "2026-12-11T11:00:00.000")],
    });
    expect(state.raid?.mapKey).toBe("reserve");
    expect(state.lastUnknownMap).toBe("hideout_preset");
});

test("known after unknown clears it", () => {
    const unknown = desktopReducer(onReserve, {
        type: "raidEvents",
        events: [event("hideout_preset", null, "2026-12-11T11:00:00.000")],
    });
    const state = desktopReducer(unknown, {
        type: "raidEvents",
        events: [event("woods_preset", "woods", "2026-12-11T12:00:00.000")],
    });
    expect(state.raid?.mapKey).toBe("woods");
    expect(state.lastUnknownMap).toBeNull();
});

test("settings and status actions", () => {
    const withDir = desktopReducer(initialDesktopState, {
        type: "logsDirChanged",
        settings: { logsDir: "D:\\Logs", screenshotsDir: null },
    });
    expect(withDir.settings.logsDir).toBe("D:\\Logs");
    const watching = desktopReducer(withDir, { type: "logStatus", status: { state: "watching", session: "s" } });
    expect(watching.logStatus).toEqual({ state: "watching", session: "s" });
});

test("quest events don't move the map", () => {
    const state = desktopReducer(onReserve, {
        type: "raidEvents",
        events: [{ type: "questAccepted", taskId: "5936d90786f7742b1420ba5b", at: 1 }],
    });
    expect(state.raid).toEqual(onReserve.raid);
    expect(state.lastUnknownMap).toBe(onReserve.lastUnknownMap);
});

test("screenshot status is kept", () => {
    const state = desktopReducer(initialDesktopState, {
        type: "screenshotStatus",
        status: { state: "watching" },
    });
    expect(state.screenshotStatus).toEqual({ state: "watching" });
    expect(state.logStatus).toEqual(initialDesktopState.logStatus);
});
