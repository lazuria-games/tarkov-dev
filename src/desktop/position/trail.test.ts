import { expect, test } from "@rstest/core";

import { raidTrail } from "./trail";

// A valid name at position x, 0, 0 facing 0 degrees.
const shot = (x: number) => `2026-12-11[22-50]_${x}.00, 0.00, 0.00_0.0, 0.0, 0.0, 1.0 (0).png`;

const raidAt = "2026-12-11T22:45:22.000";
const start = Date.parse(raidAt);

test("keeps only this raid's screenshots, oldest first", () => {
    const { points } = raidTrail(
        [
            { name: shot(3), modified: start + 9000 },
            { name: shot(1), modified: start - 1 },
            { name: shot(2), modified: start },
        ],
        raidAt,
        null,
    );
    expect(points.map((point) => point.position.x)).toEqual([2, 3]);
    expect(points[0].at).toBe(start);
});

test("ties in modified are ordered by name", () => {
    const { points } = raidTrail(
        [
            { name: shot(5), modified: start + 1 },
            { name: shot(4), modified: start + 1 },
        ],
        raidAt,
        null,
    );
    expect(points.map((point) => point.file)).toEqual([shot(4), shot(5)]);
});

test("counts this raid's png files without a position and ignores other files", () => {
    const files = [
        { name: "menu.png", modified: start + 1 },
        { name: "old.png", modified: start - 1 },
        { name: "desktop.ini", modified: start + 1 },
    ];
    expect(raidTrail(files, raidAt, null)).toEqual({ points: [], withoutPosition: 1 });
});

test("screenshots after the raid's end are left out", () => {
    const endedAt = "2026-12-11T23:58:28.026";
    const at = (time: string) => Date.parse(`2026-12-11T${time}`);
    const files = [
        { name: shot(1), modified: at("23:57:58.000") },
        { name: shot(2), modified: at("23:58:05.000") },
        { name: "menu.png", modified: at("23:58:48.000") },
    ];
    const trail = raidTrail(files, "2026-12-11T23:55:32.759", endedAt);
    expect(trail.points.map((point) => point.position.x)).toEqual([1, 2]);
    expect(trail.withoutPosition).toBe(0);

    const hideout = { name: shot(3), modified: Date.parse(endedAt) + 1 };
    const atTheEnd = { name: shot(4), modified: Date.parse(endedAt) };
    const { points } = raidTrail([...files, hideout, atTheEnd], "2026-12-11T23:55:32.759", endedAt);
    expect(points.map((point) => point.position.x)).toEqual([1, 2, 4]);
});
