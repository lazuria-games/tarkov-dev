import { expect, test } from "@rstest/core";

import { pinSaved } from "../pins/pinsSlice";
import { defaultLook } from "../pins/types";
import {
    failureForgotten,
    notebookLoaded,
    notebookReducer,
    noteSet,
    photoAdded,
    photoFailed,
    photoRemoved,
    photoRestored,
    photosAllowed,
    removedForgotten,
} from "./notebookSlice";
import { sanitizeNotebook } from "./sanitize";
import { emptyNotebook, type Photo } from "./types";

// The last digit tells the ids apart; the shape is the app's own.
const id = (n: number) => `3f2504e0-4f89-41d3-9a0c-0305e82c330${n}`;
const photo = (n: number, addedAt = n): Photo => ({
    id: id(n),
    place: { kind: "quest", questId: "5936d90786f7742b1420ba5b" },
    placeName: "Debut",
    addedAt,
});

const start = notebookReducer(undefined, notebookLoaded(emptyNotebook));
const withPhotos = (...photos: Photo[]) => notebookReducer(undefined, notebookLoaded({ notes: {}, photos }));
const ids = (state: typeof start) => state.data.photos.map((entry) => entry.id);

test("starts unloaded and without photos allowed", () => {
    const initial = notebookReducer(undefined, { type: "init" });
    expect(initial).toEqual({ data: emptyNotebook, loaded: false, canAddPhotos: false, removed: null, failure: null });
    expect(start.loaded).toBe(true);
    expect(start.canAddPhotos).toBe(false);
    expect(notebookReducer(start, photosAllowed()).canAddPhotos).toBe(true);
});

test("loading another file keeps photos allowed", () => {
    const allowed = notebookReducer(start, photosAllowed());
    expect(notebookReducer(allowed, notebookLoaded(emptyNotebook)).canAddPhotos).toBe(true);
});

test("a note is kept as it was typed", () => {
    const state = notebookReducer(start, noteSet({ questId: "q1", text: "Bring the **key** \n" }));
    expect(state.data.notes).toEqual({ q1: "Bring the **key** \n" });
});

test("an emptied note is removed", () => {
    const written = notebookReducer(start, noteSet({ questId: "q1", text: "x" }));
    const both = notebookReducer(written, noteSet({ questId: "q2", text: "y" }));
    expect(notebookReducer(both, noteSet({ questId: "q1", text: "" })).data.notes).toEqual({ q2: "y" });
    expect(notebookReducer(both, noteSet({ questId: "q1", text: " \n" })).data.notes).toEqual({ q2: "y" });
});

test("photos stay in the order they were added in, whichever arrives first", () => {
    const state = [photo(3), photo(1), photo(2)].reduce(
        (current, entry) => notebookReducer(current, photoAdded(entry)),
        start,
    );
    expect(ids(state)).toEqual([id(1), id(2), id(3)]);
});

test("a restored photo returns to its place", () => {
    const removed = notebookReducer(withPhotos(photo(1), photo(2), photo(3)), photoRemoved(id(2)));
    expect(ids(removed)).toEqual([id(1), id(3)]);
    expect(removed.removed).toEqual(photo(2));
    const restored = notebookReducer(removed, photoRestored());
    expect(ids(restored)).toEqual([id(1), id(2), id(3)]);
    expect(restored.removed).toBeNull();
    // A second Undo has nothing to bring back.
    expect(ids(notebookReducer(restored, photoRestored()))).toEqual([id(1), id(2), id(3)]);
});

test("a photo added in the same moment as others returns to its place too", () => {
    const added = [photo(2, 5), photo(3, 5), photo(1, 5)].reduce(
        (current, entry) => notebookReducer(current, photoAdded(entry)),
        start,
    );
    const before = ids(added);
    const middle = notebookReducer(added, photoRemoved(before[1]));
    expect(ids(notebookReducer(middle, photoRestored()))).toEqual(before);
});

test("a newer removal replaces the older one", () => {
    const first = notebookReducer(withPhotos(photo(1), photo(2)), photoRemoved(id(1)));
    const second = notebookReducer(first, photoRemoved(id(2)));
    expect(second.removed?.id).toBe(id(2));
    expect(ids(notebookReducer(second, photoRestored()))).toEqual([id(2)]);
});

test("removing a photo that isn't there keeps the Undo of the last one", () => {
    const first = notebookReducer(withPhotos(photo(1), photo(2)), photoRemoved(id(1)));
    expect(notebookReducer(first, photoRemoved(id(9)))).toBe(first);
});

test("loading another file forgets the removed photo", () => {
    const removed = notebookReducer(withPhotos(photo(1)), photoRemoved(id(1)));
    const other = notebookReducer(removed, notebookLoaded({ notes: {}, photos: [photo(2)] }));
    expect(other.removed).toBeNull();
    expect(ids(notebookReducer(other, photoRestored()))).toEqual([id(2)]);
});

// What is saved is `data`: a new object would mean another write of the file.
test("forgetting the removed photo and allowing photos change nothing that is saved", () => {
    const removed = notebookReducer(withPhotos(photo(1), photo(2)), photoRemoved(id(1)));
    const forgotten = notebookReducer(removed, removedForgotten());
    expect(forgotten.removed).toBeNull();
    expect(forgotten.data).toBe(removed.data);
    expect(notebookReducer(removed, photosAllowed()).data).toBe(removed.data);
});

test("a failure is kept until it is forgotten, beside the removed photo and outside what is saved", () => {
    const removed = notebookReducer(withPhotos(photo(1), photo(2)), photoRemoved(id(1)));
    const failed = notebookReducer(removed, photoFailed("This is not an image."));
    expect(failed.failure).toBe("This is not an image.");
    expect(failed.removed).toEqual(photo(1));
    expect(failed.data).toBe(removed.data);
    const forgotten = notebookReducer(failed, failureForgotten());
    expect(forgotten.failure).toBeNull();
    expect(forgotten.removed).toEqual(photo(1));
    expect(forgotten.data).toBe(removed.data);
});

test("a note leaves the photos' list as it was, so nothing of the photos renders", () => {
    const state = withPhotos(photo(1));
    expect(notebookReducer(state, noteSet({ questId: "q1", text: "x" })).data.photos).toBe(state.data.photos);
});

test("reads every kind of place and orders the list", () => {
    const position = { x: 1.5, y: -2, z: 3 };
    const photos: Photo[] = [
        photo(1),
        { ...photo(2), place: { kind: "objective", objectiveId: "o1" }, address: "https://example.com/a.png" },
        {
            ...photo(3),
            place: { kind: "objectivePin", objectiveId: "o1", map: "factory", position },
            address: "http://example.com/b.png",
            onlineOnly: true,
        },
        { ...photo(4), place: { kind: "pin", pin: "extract_pmc", map: "customs", position } },
        { ...photo(5), place: { kind: "ownPin", pinId: "own-1", map: "customs" } },
    ];
    const raw = JSON.parse(JSON.stringify([...photos].reverse()));
    expect(sanitizeNotebook({ q1: "text" }, raw)).toEqual({ notes: { q1: "text" }, photos });
});

test("drops damaged notes and photos one by one", () => {
    const position = { x: 1, y: 2, z: 3 };
    const pin = { kind: "pin", pin: "lock", map: "customs", position };
    const bad: unknown[] = [
        null,
        "x",
        { ...photo(2), id: "../progress" },
        { ...photo(2), id: id(2).toUpperCase() },
        { ...photo(2), id: `${id(2)}\n` },
        { ...photo(2), place: undefined },
        { ...photo(2), place: { kind: "quest" } },
        { ...photo(2), place: { kind: "objective", objectiveId: 3 } },
        { ...photo(2), place: { kind: "toString" } },
        { ...photo(2), place: { ...pin, pin: "toString" } },
        { ...photo(2), place: { ...pin, map: "" } },
        { ...photo(2), place: { ...pin, position: { x: 1, y: 2 } } },
        { ...photo(2), place: { ...pin, position: { x: 1, y: 2, z: Infinity } } },
        { ...photo(2), place: { kind: "objectivePin", map: "customs", position } },
        { ...photo(2), place: { kind: "ownPin", map: "customs" } },
        { ...photo(2), place: { kind: "ownPin", pinId: "own-1", map: "" } },
        { ...photo(2), address: "file:///C:/a.png" },
        { ...photo(2), address: "javascript:alert(1)" },
        { ...photo(2), address: 7 },
        { ...photo(2), onlineOnly: true },
    ];
    const notes = { q1: "kept", q2: "", q3: 4, q4: "  " };
    const repeated = { ...photo(1), placeName: "Again" };
    expect(sanitizeNotebook(notes, [photo(1), ...bad, repeated, photo(3)])).toEqual({
        notes: { q1: "kept" },
        photos: [photo(1), photo(3)],
    });
    expect(sanitizeNotebook("x", { length: 1 })).toEqual(emptyNotebook);
    expect(sanitizeNotebook(undefined, undefined)).toEqual(emptyNotebook);
});

test("a photo without a name or a date is still the player's photo", () => {
    const raw = { ...photo(1), placeName: undefined, addedAt: "yesterday" };
    expect(sanitizeNotebook({}, [raw]).photos).toEqual([{ ...photo(1), placeName: "", addedAt: 0 }]);
});

test("photos of an own pin follow its name, the one that waits for Undo too", () => {
    const onPin = (n: number, pinId: string): Photo => ({
        ...photo(n),
        place: { kind: "ownPin", pinId, map: "customs" },
        placeName: "Pin",
    });
    const before = notebookReducer(
        withPhotos(onPin(1, "a"), onPin(2, "b"), onPin(3, "a"), photo(4)),
        photoRemoved(id(3)),
    );
    const pin = { id: "a", map: "customs", name: "Marked room", spot: { x: 0, z: 0 }, floor: null, ...defaultLook };
    const after = notebookReducer(before, pinSaved(pin));
    expect(after.data.photos.map((entry) => entry.placeName)).toEqual(["Marked room", "Pin", "Debut"]);
    expect(after.removed?.placeName).toBe("Marked room");
    // A pin saved without a new name leaves the notebook as it is.
    expect(notebookReducer(after, pinSaved({ ...pin, color: "#ffffff" }))).toBe(after);
});
