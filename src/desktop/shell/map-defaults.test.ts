import { afterEach, expect, test } from "@rstest/core";

import { seedMapSettings } from "./map-defaults";

afterEach(() => localStorage.clear());

const stored = () => JSON.parse(localStorage.getItem("savedMapSettings") ?? "null");

test("seeds only-active on first run", () => {
    seedMapSettings(localStorage);
    expect(stored().showOnlyActiveTasks).toBe(true);
    expect(stored().hiddenTasks).toEqual([]);
});

test("turns only-active on once for settings saved before the tracker", () => {
    localStorage.setItem("savedMapSettings", JSON.stringify({ showOnlyActiveTasks: false, hiddenTasks: ["q1"] }));
    seedMapSettings(localStorage);
    expect(stored()).toEqual({ showOnlyActiveTasks: true, expandMapLegend: true, hiddenTasks: [] });
});

test("keeps the player's later choice", () => {
    seedMapSettings(localStorage);
    const turnedOff = JSON.stringify({ ...stored(), showOnlyActiveTasks: false });
    localStorage.setItem("savedMapSettings", turnedOff);
    seedMapSettings(localStorage);
    expect(localStorage.getItem("savedMapSettings")).toBe(turnedOff);
});

test("replaces unreadable settings", () => {
    localStorage.setItem("savedMapSettings", "{not json");
    seedMapSettings(localStorage);
    expect(stored().showOnlyActiveTasks).toBe(true);
});

test("the app's own map settings are set at every start", () => {
    seedMapSettings(localStorage);
    const saved = {
        showOnlyActiveTasks: false,
        expandMapLegend: false,
        hiddenTasks: ["q1"],
        hiddenLayers: ["lock"],
    };
    localStorage.setItem("savedMapSettings", JSON.stringify(saved));
    seedMapSettings(localStorage);
    expect(stored()).toEqual({
        showOnlyActiveTasks: false,
        expandMapLegend: true,
        hiddenTasks: [],
        hiddenLayers: ["lock"],
    });
});
