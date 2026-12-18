import { expect, test } from "@rstest/core";

import { distance, middle, outlineOf, toLatLng, toSpot } from "./shape-geometry";

const pin = { x: 10, z: -20 };

test("a place on the map and back, to the centimeter", () => {
    expect(toLatLng(pin)).toEqual([-20, 10]);
    expect(toSpot({ lat: -20.1234, lng: 10.006 })).toEqual({ x: 10.01, z: -20.12 });
});

test("a line starts at the pin, an area doesn't have it", () => {
    const points = [
        { x: 0, z: 0 },
        { x: 5, z: 0 },
        { x: 5, z: 5 },
    ];
    expect(outlineOf(pin, { kind: "line", points })).toEqual([pin, ...points]);
    expect(outlineOf(pin, { kind: "area", points })).toEqual(points);
});

test("a circle keeps its distance on all 64 points", () => {
    const points = outlineOf(pin, { kind: "circle", radius: 42 });
    expect(points).toHaveLength(64);
    expect(new Set(points.map((point) => `${point.x},${point.z}`)).size).toBe(64);
    for (const point of points) {
        expect(distance(pin, point)).toBeCloseTo(42);
    }
});

test("the middle is as far from both", () => {
    expect(middle({ x: 0, z: 0 }, { x: 4, z: -6 })).toEqual({ x: 2, z: -3 });
});
