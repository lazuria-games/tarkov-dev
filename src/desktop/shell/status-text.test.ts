import { describe, expect, test } from "@rstest/core";

import { initialDesktopState } from "../desktop-state";
import { statusText } from "./StatusStrip";

const name = (key: string) => ({ interchange: "Interchange" })[key] ?? key;

test("watching with a raid", () => {
    const state = {
        ...initialDesktopState,
        logStatus: { state: "watching" as const, session: "s" },
        raid: { mapKey: "interchange", raw: "shopping_mall", at: "2026-12-11T12:37:03.881", endedAt: null },
    };
    expect(statusText(state, name)).toBe("Logs: watching · Raid: Interchange (shopping_mall) · 12:37");
});

test("missing folder", () => {
    const state = { ...initialDesktopState, logStatus: { state: "missing-folder" as const } };
    expect(statusText(state, name)).toBe("Logs: folder not found — set it in Settings");
});

test("error and unknown map", () => {
    const state = {
        ...initialDesktopState,
        logStatus: { state: "error" as const, message: "outside-roots" },
        lastUnknownMap: "hideout_preset",
    };
    expect(statusText(state, name)).toBe("Logs: error — outside-roots · Unknown map: hideout_preset");
});

test("quest counts", () => {
    const state = { ...initialDesktopState, logStatus: { state: "watching" as const, session: "s" } };
    expect(statusText(state, name, { accepted: 3, unknownEvents: 2 })).toBe(
        "Logs: watching · Quests: 3 accepted · 2 log events for unknown quests",
    );
    expect(statusText(state, name, { accepted: 0, unknownEvents: 0 })).toBe("Logs: watching · Quests: 0 accepted");
    expect(statusText(state, name, { accepted: 1, unknownEvents: 1 })).toBe(
        "Logs: watching · Quests: 1 accepted · 1 log event for an unknown quest",
    );
});

describe("screenshots in the strip", () => {
    const watching = { ...initialDesktopState, logStatus: { state: "watching" as const, session: "s" } };
    const at = new Date(2026, 11, 11, 12, 41, 30).getTime();

    test("the last screenshot's local time", () => {
        const state = { ...watching, screenshotStatus: { state: "watching" as const } };
        expect(statusText(state, name, undefined, { last: at, withoutPosition: 0 })).toBe(
            "Logs: watching · Last screenshot 12:41",
        );
        expect(statusText(state, name, undefined, { last: null, withoutPosition: 0 })).toBe("Logs: watching");
    });

    test("a missing folder", () => {
        const state = { ...watching, screenshotStatus: { state: "missing-folder" as const } };
        expect(statusText(state, name)).toBe("Logs: watching · Screenshots: folder not found yet");
    });

    test("an error", () => {
        const state = { ...watching, screenshotStatus: { state: "error" as const, message: "outside-roots" } };
        expect(statusText(state, name)).toBe("Logs: watching · Screenshots: error — outside-roots");
    });

    test("screenshots without a position", () => {
        const state = { ...watching, screenshotStatus: { state: "watching" as const } };
        expect(statusText(state, name, undefined, { last: null, withoutPosition: 1 })).toBe(
            "Logs: watching · 1 screenshot without a position",
        );
        expect(statusText(state, name, undefined, { last: at, withoutPosition: 2 })).toBe(
            "Logs: watching · Last screenshot 12:41 · 2 screenshots without a position",
        );
    });
});
