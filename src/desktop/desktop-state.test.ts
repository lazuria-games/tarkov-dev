import { describe, expect, test } from "@rstest/core";

import { type DesktopState, desktopReducer, initialDesktopState } from "./desktop-state";
import type { GameEvent, RaidEnded, RaidMapLoaded } from "./game-files/types";

const event = (raw: string, mapKey: string | null, at: string): RaidMapLoaded => ({
    type: "raidMapLoaded",
    raw,
    mapKey,
    at,
});

const end = (at: string): RaidEnded => ({ type: "raidEnded", at });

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
    expect(state.raid).toEqual({
        mapKey: "streets-of-tarkov",
        raw: "city_preset",
        at: "2026-12-11T11:00:00.000",
        endedAt: null,
    });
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

test("equal statuses keep the state object", () => {
    const logs = { state: "error" as const, session: "s", message: "busy" };
    const withLogs = desktopReducer(initialDesktopState, { type: "logStatus", status: logs });
    expect(desktopReducer(withLogs, { type: "logStatus", status: { ...logs } })).toBe(withLogs);
    for (const change of [{ state: "watching" as const }, { session: "t" }, { message: "other" }]) {
        const status = { ...logs, ...change };
        expect(desktopReducer(withLogs, { type: "logStatus", status }).logStatus).toEqual(status);
    }

    const shots = { state: "error" as const, message: "busy" };
    const withShots = desktopReducer(initialDesktopState, { type: "screenshotStatus", status: shots });
    expect(desktopReducer(withShots, { type: "screenshotStatus", status: { ...shots } })).toBe(withShots);
    const other = { ...shots, message: "other" };
    expect(desktopReducer(withShots, { type: "screenshotStatus", status: other }).screenshotStatus).toEqual(other);
});

describe("the end of a raid", () => {
    const raidEvents = (state: DesktopState, ...events: GameEvent[]) =>
        desktopReducer(state, { type: "raidEvents", events });

    test("ends once and keeps the first time", () => {
        const ended = raidEvents(onReserve, end("2026-12-11T10:30:00.000"));
        expect(ended.raid).toEqual({ ...onReserve.raid, endedAt: "2026-12-11T10:30:00.000" });
        // The line is written again in the menu.
        expect(raidEvents(ended, end("2026-12-11T10:31:00.000"))).toBe(ended);
    });

    test("menu lines before any raid do nothing", () => {
        expect(raidEvents(initialDesktopState, end("2026-12-11T09:00:00.000"))).toBe(initialDesktopState);
    });

    test("the end of a raid on an unknown map leaves the previous raid alone", () => {
        const unknown = raidEvents(onReserve, event("new_map", null, "2026-12-11T11:00:00.000"));
        expect(raidEvents(unknown, end("2026-12-11T11:30:00.000"))).toBe(unknown);
    });

    test("the next map is a raid that goes on", () => {
        const ended = raidEvents(onReserve, end("2026-12-11T10:30:00.000"));
        const next = raidEvents(ended, event("woods_preset", "woods", "2026-12-11T11:00:00.000"));
        expect(next.raid).toEqual({
            mapKey: "woods",
            raw: "woods_preset",
            at: "2026-12-11T11:00:00.000",
            endedAt: null,
        });
    });

    test("a whole session in one batch", () => {
        const session = [
            event("rezerv_base_preset", "reserve", "2026-12-11T10:00:00.000"),
            end("2026-12-11T10:30:00.000"),
            end("2026-12-11T10:31:00.000"),
            event("woods_preset", "woods", "2026-12-11T11:00:00.000"),
            end("2026-12-11T11:30:00.000"),
        ];
        const state = raidEvents(initialDesktopState, ...session);
        expect(state.raid).toEqual({
            mapKey: "woods",
            raw: "woods_preset",
            at: "2026-12-11T11:00:00.000",
            endedAt: "2026-12-11T11:30:00.000",
        });
        // Replayed, as after a settings change.
        expect(raidEvents(state, ...session)).toBe(state);
    });
});
