import { afterEach, expect, test } from "@rstest/core";

import { seedMapSettings } from "./map-defaults";

afterEach(() => localStorage.clear());

test("seeds only-active on first run", () => {
    seedMapSettings(localStorage);
    const stored = JSON.parse(localStorage.getItem("savedMapSettings") ?? "null");
    expect(stored.showOnlyActiveTasks).toBe(true);
    expect(stored.hiddenTasks).toEqual([]);
});

test("keeps the player's setting", () => {
    const existing = JSON.stringify({ showOnlyActiveTasks: false, hiddenTasks: ["q1"] });
    localStorage.setItem("savedMapSettings", existing);
    seedMapSettings(localStorage);
    expect(localStorage.getItem("savedMapSettings")).toBe(existing);
});
