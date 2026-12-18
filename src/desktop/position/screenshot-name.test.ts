import { expect, test } from "@rstest/core";

import { headingOf, parseScreenshotName } from "./screenshot-name";

test("reads position and heading from real names", () => {
    // Taken on Reserve from one spot, the second after turning right.
    const first = parseScreenshotName(
        "2026-12-11[23-57]_-141.41, -5.40, 62.44_-0.00307, -0.94826, -0.00454, 0.31745_11.76 (0).png",
    );
    const second = parseScreenshotName(
        "2026-12-11[23-58]_-141.27, -5.39, 62.43_0.01311, 0.52521, 0.00809, -0.85083_11.77 (0).png",
    );
    expect(first?.position).toEqual({ x: -141.41, y: -5.4, z: 62.44 });
    expect(first?.rotation).toBeCloseTo(217.02, 1);
    expect(second?.rotation).toBeCloseTo(296.63, 1);
});

test("the part after the rotation is optional, and small numbers may use an exponent", () => {
    const parsed = parseScreenshotName("2026-12-11[22-47]_1.00, 2.00, 3.00_0.0, 1E-05, 0.0, 1.0 (12).png");
    expect(parsed?.position).toEqual({ x: 1, y: 2, z: 3 });
});

test("a name without a position gives null", () => {
    expect(parseScreenshotName("2026-12-11[23-58] (0).png")).toBeNull(); // taken in the main menu
    expect(parseScreenshotName("notes.png")).toBeNull();
});

test("headings run clockwise from 0 to 360", () => {
    expect(headingOf({ x: 0, y: 0, z: 0, w: 1 })).toBeCloseTo(0, 1);
    expect(headingOf({ x: 0, y: 1, z: 0, w: 0 })).toBeCloseTo(180, 1);
    expect(headingOf({ x: 0, y: -0.70711, z: 0, w: 0.70711 })).toBeCloseTo(270, 1);
});

test("heading ignores how far up or down the player looks", () => {
    // Turned 45°, looking 60° down.
    expect(headingOf({ x: 0.46194, y: 0.33141, z: -0.19134, w: 0.8001 })).toBeCloseTo(45, 1);
});
