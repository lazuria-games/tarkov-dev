import { expect, test } from "@rstest/core";

import { type LostMap, lostPhotos, type LostQuest } from "./lost-places";
import type { Photo, PhotoPlace, PinKind } from "./types";

const spot = { x: 1.25, y: 2, z: -3 };
const photo = (place: PhotoPlace): Photo => ({
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    place,
    placeName: "Somewhere",
    addedAt: 1,
});
const pin = (kind: PinKind, map = "customs", position = spot) => photo({ kind: "pin", pin: kind, map, position });

const quests = [{ id: "q1", objectives: [{ id: "o1" }, { id: "o2" }] }];
const customs = { normalizedName: "customs", spawns: [{ position: spot }] };

// For the tests without own pins.
const lost = (photos: Photo[], data: { quests: LostQuest[]; maps: LostMap[] }) =>
    lostPhotos(photos, { ...data, ownPinIds: new Set() });

test("a pin that moved loses its photo, and gets it back", () => {
    const photos = [pin("spawn")];
    const moved = { normalizedName: "customs", spawns: [{ position: { ...spot, x: 1.5 } }] };
    expect(lost(photos, { quests, maps: [customs] })).toEqual([]);
    expect(lost(photos, { quests, maps: [moved] })).toEqual(photos);
    expect(lost(photos, { quests, maps: [customs] })).toEqual([]);
});

test("a pin on one variant is enough", () => {
    const day = { normalizedName: "factory", locks: [] };
    // The same lock is up to 5 cm away on the other variant.
    const night = { normalizedName: "night-factory", locks: [{ position: { x: 1.248, y: 2.004, z: -3.04 } }] };
    expect(lost([pin("lock", "factory")], { quests, maps: [day, night] })).toEqual([]);
    expect(lost([pin("lock", "factory")], { quests, maps: [day] })).toHaveLength(1);
});

test("quests and objectives that are gone lose their photos", () => {
    const kept = [photo({ kind: "quest", questId: "q1" }), photo({ kind: "objective", objectiveId: "o2" })];
    const gone = [photo({ kind: "quest", questId: "q9" }), photo({ kind: "objective", objectiveId: "o9" })];
    expect(lost([...kept, ...gone], { quests, maps: [customs] })).toEqual(gone);
});

test("a lost pin of a known objective is not lost", () => {
    const place = (objectiveId: string) =>
        photo({ kind: "objectivePin", objectiveId, map: "customs", position: { x: 99, y: 0, z: 0 } });
    expect(lost([place("o1"), place("o9")], { quests, maps: [customs] })).toEqual([place("o9")]);
});

test("nothing is lost before the data loads", () => {
    const ofQuests = [
        photo({ kind: "quest", questId: "q9" }),
        photo({ kind: "objective", objectiveId: "o9" }),
        photo({ kind: "objectivePin", objectiveId: "o9", map: "customs", position: spot }),
    ];
    const ofMaps = [pin("lock")];
    const photos = [...ofQuests, ...ofMaps];
    expect(lost(photos, { quests: [], maps: [] })).toEqual([]);
    expect(lost(photos, { quests, maps: [] })).toEqual(ofQuests);
    expect(lost(photos, { quests: [], maps: [customs] })).toEqual(ofMaps);
});

test("a scav extract doesn't stand for a PMC one on the same spot", () => {
    const maps = [{ normalizedName: "customs", extracts: [{ faction: "scav", position: spot }] }];
    expect(lost([pin("extract_pmc"), pin("extract_scav")], { quests, maps })).toEqual([pin("extract_pmc")]);
});

// The fields the maps of the game's data have, one entry in each.
test("every kind of pin is found in its own part of the map's data", () => {
    const at = (x: number) => ({ ...spot, x });
    const map = {
        normalizedName: "customs",
        spawns: [{ position: at(1) }],
        lootContainers: [{ position: at(2) }],
        lootLoose: [{ position: at(3) }],
        stationaryWeapons: [{ position: at(4) }],
        btrStops: [{ name: "Stop", ...at(5) }],
        transits: [{ position: at(6) }],
        extracts: [{ faction: "pmc", position: at(7) }, { faction: "scav", position: at(8) }, { position: at(9) }],
        locks: [{ position: at(10) }],
        switches: [{ position: at(11) }],
        hazards: [{ position: at(12) }],
        artillery: { zones: [{ position: at(13) }] },
    };
    const kinds: PinKind[] = [
        "spawn",
        "container",
        "loose-loot",
        "stationarygun",
        "btr-stop",
        "transit",
        "extract_pmc",
        "extract_scav",
        "extract_shared",
        "lock",
        "switch",
        "hazard",
    ];
    const photos = [
        ...kinds.map((kind, index) => pin(kind, "customs", at(index + 1))),
        pin("hazard", "customs", at(13)),
    ];
    expect(lost(photos, { quests, maps: [map] })).toEqual([]);
    const swapped = kinds.map((kind, index) => pin(kind, "customs", at(((index + 1) % kinds.length) + 1)));
    expect(lost(swapped, { quests, maps: [map] })).toEqual(swapped);
    // Older data has no artillery or BTR stops, and some maps have null there.
    const bare = { normalizedName: "customs", artillery: null, btrStops: null };
    expect(lost(photos, { quests, maps: [bare] })).toEqual(photos);
});

test("a photo of an own pin is lost only while the pin doesn't exist", () => {
    const own = [
        photo({ kind: "ownPin", pinId: "own-1", map: "customs" }),
        photo({ kind: "ownPin", pinId: "own-2", map: "customs" }),
    ];
    const existing = (...ids: string[]) => new Set(ids);
    // Own pins don't come from the game's data, so it doesn't matter whether that has loaded.
    for (const data of [
        { quests, maps: [customs] },
        { quests: [], maps: [] },
    ]) {
        expect(lostPhotos(own, { ...data, ownPinIds: existing("own-1", "own-2") })).toEqual([]);
        expect(lostPhotos(own, { ...data, ownPinIds: existing("own-1") })).toEqual([own[1]]);
        expect(lostPhotos(own, { ...data, ownPinIds: existing() })).toEqual(own);
        expect(lostPhotos(own, { ...data, ownPinIds: null })).toEqual([]); // not loaded yet
    }
});
