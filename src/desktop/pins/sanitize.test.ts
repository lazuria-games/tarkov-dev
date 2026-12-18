import { expect, test } from "@rstest/core";

import { sanitizePins } from "./sanitize";
import { defaultLook, type OwnPin } from "./types";

const pin = (id: string, more: Partial<OwnPin> = {}): OwnPin => ({
    id,
    map: "customs",
    name: "Dorms",
    floor: null,
    spot: { x: -12.5, z: 301 },
    ...defaultLook,
    ...more,
});
// As the file has it, with fields no pin of this app would have.
const read = (raw: Record<string, unknown>) => sanitizePins(JSON.parse(JSON.stringify([{ ...pin("a"), ...raw }])))[0];

const corner = (x: number) => ({ x, z: x * 2 });

test("a pin is read back as it was saved", () => {
    const pins = [
        pin("plain"),
        pin("line", { shape: { kind: "line", points: [corner(1)] }, group: "Spawns", icon: "spawn_pmc" }),
        pin("area", {
            shape: { kind: "area", points: [corner(1), corner(2), { x: -3, z: 0 }] },
            floor: "2nd Floor",
            filled: false,
            opacity: 10,
            width: 12,
        }),
        pin("circle", { shape: { kind: "circle", radius: 0.5 }, map: "woods", color: "#00ff7f", group: "Loose Loot" }),
    ];
    expect(sanitizePins(JSON.parse(JSON.stringify(pins)))).toEqual(pins);
});

test("what is wrong in a pin is repaired", () => {
    const damaged = { name: "", icon: "nope", group: "Nope", color: "red", width: "4", opacity: null, filled: "x" };
    expect(read(damaged)).toEqual(pin("a", { name: "Pin" }));
    expect(read({ name: "  " }).name).toBe("Pin");
    expect(read({ name: 7, icon: 7, group: 7, color: 7, floor: 3, shape: 7 })).toEqual(pin("a", { name: "Pin" }));
    expect(read({ icon: "toString", group: "toString", shape: { kind: "toString" } })).toEqual(pin("a"));

    expect(read({ width: 99 }).width).toBe(12);
    expect(read({ width: 0 }).width).toBe(1);
    expect(read({ width: 2.6 }).width).toBe(3);
    expect(read({ opacity: 5 }).opacity).toBe(10);
    expect(read({ opacity: 250 }).opacity).toBe(100);
    expect(read({ opacity: 49.5 }).opacity).toBe(50);

    expect(read({ map: "night-factory" }).map).toBe("factory");
    expect(read({ color: "#FF00Aa" }).color).toBe("#ff00aa");
    // The color goes into the map's HTML as it is.
    for (const color of ["#fff", "#ff5a4dff", '#ff5a4d"><img>', "#gggggg", "#ff5a4d\n"]) {
        expect(read({ color }).color).toBe("#ff5a4d");
    }
});

test("only the fields of a pin are taken over", () => {
    expect(read({ extra: 1, spot: { x: 1, z: 2, y: 3 }, shape: { kind: "circle", radius: 2, points: [] } })).toEqual(
        pin("a", { spot: { x: 1, z: 2 }, shape: { kind: "circle", radius: 2 } }),
    );
});

test("a half-written pin gets what it lacks", () => {
    expect(sanitizePins([{ id: "a", map: "customs", spot: { x: 0, z: 0 } }])).toEqual([
        pin("a", { name: "Pin", spot: { x: 0, z: 0 } }),
    ]);
});

test("a long name is cut to 80 characters, never in the middle of an emoji", () => {
    expect(read({ name: "x".repeat(100) }).name).toBe("x".repeat(80));
    expect(read({ name: `${"x".repeat(79)}😀😀` }).name).toBe(`${"x".repeat(79)}😀`);
});

// A later version of the map data may have it again; until then floorOf shows the main one.
test("a floor the map doesn't have is kept", () => {
    expect(read({ floor: "9th Floor" }).floor).toBe("9th Floor");
});

test("a shape with too few good points is left out, the pin stays", () => {
    const bad = [null, 3, {}, { x: 1 }, { x: "1", z: 2 }, { x: 1, z: null }];
    expect(read({ shape: { kind: "line", points: bad } })).toEqual(pin("a"));
    expect(read({ shape: { kind: "line" } })).toEqual(pin("a"));
    expect(read({ shape: { kind: "area", points: [corner(1), ...bad, corner(2)] } })).toEqual(pin("a"));
    expect(read({ shape: { kind: "area", points: { length: 3 } } })).toEqual(pin("a"));
    // Enough good ones: only the bad are lost.
    expect(read({ shape: { kind: "area", points: [corner(1), ...bad, corner(2), corner(3)] } }).shape).toEqual({
        kind: "area",
        points: [corner(1), corner(2), corner(3)],
    });
    for (const radius of [0, -1, NaN, Infinity, "5", undefined]) {
        expect(sanitizePins([{ ...pin("a"), shape: { kind: "circle", radius } }])).toEqual([pin("a")]);
    }
});

test("a pin without a place, a map or an id, or with an id seen before, is left out", () => {
    const bad: unknown[] = [
        null,
        "x",
        [],
        { ...pin("b"), id: undefined },
        { ...pin("b"), id: "" },
        { ...pin("b"), id: 5 },
        { ...pin("b"), map: undefined },
        { ...pin("b"), map: " " },
        { ...pin("b"), spot: undefined },
        { ...pin("b"), spot: { x: 1 } },
        { ...pin("b"), spot: { x: 1, z: NaN } },
        { ...pin("b"), spot: [1, 2] },
    ];
    expect(sanitizePins([pin("a"), ...bad, pin("a", { name: "Again" }), pin("c")])).toEqual([pin("a"), pin("c")]);
    // A bad one doesn't take its id from a good one after it.
    expect(sanitizePins([{ ...pin("b"), spot: null }, pin("b")])).toEqual([pin("b")]);
});

test("raw that is no list gives none", () => {
    for (const raw of [undefined, null, 3, "x", {}, { length: 1 }]) {
        expect(sanitizePins(raw)).toEqual([]);
    }
});
