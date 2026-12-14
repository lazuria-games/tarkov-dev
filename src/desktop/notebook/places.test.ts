import { expect, test } from "@rstest/core";

import { baseMapKey } from "../quests/quest-maps";
import { createDesktopStore } from "../store";
import { noteSet, photoAdded } from "./notebookSlice";
import { objectivePhotos, photosByPlace, pinPhotos, samePlace, selectPhotosByPlace } from "./places";
import type { Photo, PhotoPlace } from "./types";

const spot = { x: 10, y: 0, z: -4.25 };
const at = (x: number): PhotoPlace => ({ kind: "pin", pin: "spawn", map: "customs", position: { ...spot, x } });
const objective: PhotoPlace = { kind: "objective", objectiveId: "o1" };
const objectivePin = (x: number, map = "customs"): PhotoPlace => ({
    kind: "objectivePin",
    objectiveId: "o1",
    map,
    position: { ...spot, x },
});
const photo = (n: number, place: PhotoPlace): Photo => ({
    id: `3f2504e0-4f89-41d3-9a0c-0305e82c330${n}`,
    place,
    placeName: "Shooting Cans: Locate the weapon",
    addedAt: n,
});

test("a pin at most 5 cm away on each axis is the same place", () => {
    expect(samePlace(at(10), at(10.04))).toBe(true);
    expect(samePlace(at(10.04), at(10))).toBe(true);
    // 10.05 - 10 is a little over 0.05 in floating point.
    expect(samePlace(at(10), at(10.05))).toBe(true);
    expect(samePlace(at(10), at(10.1))).toBe(false);
    expect(samePlace(at(-0.02), at(0.02))).toBe(true);
    const moved = (change: Partial<typeof spot>): PhotoPlace => ({
        kind: "pin",
        pin: "spawn",
        map: "customs",
        position: { ...spot, ...change },
    });
    expect(samePlace(moved({}), moved({ x: 10.04, y: 0.04, z: -4.21 }))).toBe(true);
    expect(samePlace(moved({}), moved({ y: 0.1 }))).toBe(false);
    expect(samePlace(moved({}), moved({ z: -4.35 }))).toBe(false);
});

// The game's own positions of one pin of the quest Black Swan.
test("the same pin on a variant of the map is the same place", () => {
    const blackSwan = (map: string, x: number, y: number, z: number): PhotoPlace => ({
        kind: "objectivePin",
        objectiveId: "669fb647a5be751be095da27",
        map,
        position: { x, y, z },
    });
    const day = blackSwan("factory", 34.43, -1.48, -4.45);
    const night = blackSwan("night-factory", 34.428, -1.476, -4.445);
    expect(samePlace(day, night)).toBe(true);
    const photos = [photo(1, day)];
    expect(pinPhotos(photosByPlace(photos), night)).toEqual(photos);
});

test("kinds, maps and objectives on one spot are places of their own", () => {
    const places: PhotoPlace[] = [
        at(1),
        { kind: "pin", pin: "lock", map: "customs", position: { ...spot, x: 1 } },
        { kind: "pin", pin: "spawn", map: "woods", position: { ...spot, x: 1 } },
        objectivePin(1),
        { kind: "objectivePin", objectiveId: "o2", map: "customs", position: { ...spot, x: 1 } },
        objective,
        { kind: "quest", questId: "o1" },
        { kind: "ownPin", pinId: "o1", map: "customs" },
        { kind: "ownPin", pinId: "o2", map: "customs" },
    ];
    for (const a of places) {
        expect(places.filter((b) => samePlace(a, b))).toEqual([a]);
        expect(pinPhotos(photosByPlace(places.map((place, n) => photo(n, place))), a).map((p) => p.place)).toContain(a);
    }
});

test("an objective shows its pins' photos and a pin shows its objective's", () => {
    const photos = [
        photo(1, objectivePin(1)),
        photo(2, objective),
        photo(3, objectivePin(1)),
        photo(4, { kind: "objective", objectiveId: "o2" }),
        photo(5, { kind: "quest", questId: "o1" }),
    ];
    expect(objectivePhotos(photos, "o1")).toEqual([photos[0], photos[1], photos[2]]);
    // In the order they were added in, not the pin's own first.
    expect(pinPhotos(photosByPlace(photos), objectivePin(1))).toEqual([photos[0], photos[1], photos[2]]);
});

test("one pin's photo stays off the other pins", () => {
    const photos = [photo(1, objectivePin(1)), photo(2, at(1))];
    const byPlace = photosByPlace(photos);
    expect(pinPhotos(byPlace, objectivePin(2))).toEqual([]);
    expect(pinPhotos(byPlace, at(2))).toEqual([]);
    expect(pinPhotos(byPlace, at(1))).toEqual([photos[1]]);
    expect(pinPhotos(byPlace, objective)).toEqual([]);
});

// A pin without photos must give the same list every time, or what shows it would render again.
test("places without photos share one empty list", () => {
    const byPlace = photosByPlace([photo(1, at(1))]);
    const none = pinPhotos(byPlace, at(2));
    expect(none).toEqual([]);
    expect(pinPhotos(byPlace, at(3))).toBe(none);
    expect(pinPhotos(byPlace, objectivePin(1))).toBe(none);
    expect(pinPhotos(byPlace, { kind: "quest", questId: "q1" })).toBe(none);
});

test("night factory counts as factory", () => {
    expect(baseMapKey("night-factory")).toBe("factory");
    expect(baseMapKey("ground-zero-21")).toBe("ground-zero");
    expect(baseMapKey("infected-factory")).toBe("factory");
    expect(baseMapKey("infected-lab")).toBe("the-lab");
    expect(baseMapKey("customs")).toBe("customs");
    const photos = [photo(1, objectivePin(1, "factory"))];
    expect(pinPhotos(photosByPlace(photos), objectivePin(1, "night-factory"))).toEqual(photos);
});

test("a typed note doesn't work the photos out again", () => {
    const store = createDesktopStore();
    store.dispatch(photoAdded(photo(1, at(1))));
    const before = selectPhotosByPlace(store.getState());
    expect(pinPhotos(before, at(1))).toEqual([photo(1, at(1))]);
    store.dispatch(noteSet({ questId: "q1", text: "x" }));
    expect(selectPhotosByPlace(store.getState())).toBe(before);
    store.dispatch(photoAdded(photo(2, at(2))));
    expect(selectPhotosByPlace(store.getState())).not.toBe(before);
});
