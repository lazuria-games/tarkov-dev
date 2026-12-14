import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { fetchMaps } from "../../features/maps/index.js";
import { fetchQuests } from "../../features/quests/index.js";
import { photoAdded, photoRestored } from "../notebook/notebookSlice";
import type { Photo, PhotoPlace } from "../notebook/types";
import { pinDeleted, pinRestored, pinsLoaded } from "../pins/pinsSlice";
import { defaultLook, type OwnPin } from "../pins/types";
import { createDesktopStore } from "../store";
import LostPhotos from "./LostPhotos";

rs.mock("../game-files/tauri-bridge", () => ({
    photoUrl: (id: string) => `http://photo.localhost/${id}.webp`,
}));

const spot = { x: 205.12, y: 1.5, z: -80.4 };
const photo = (n: number, place: PhotoPlace, placeName: string): Photo => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    place,
    placeName,
    addedAt: n,
});
const extract = (x: number): PhotoPlace => ({
    kind: "pin",
    pin: "extract_pmc",
    map: "factory",
    position: { ...spot, x },
});

const quests = [{ id: "q1", name: "Debut", objectives: [{ id: "o1" }] }];
const maps = [
    { id: "m1", name: "Factory", normalizedName: "factory", extracts: [{ faction: "pmc", position: spot }] },
    { id: "m2", name: "Night Factory", normalizedName: "night-factory", extracts: [] },
];

let store: ReturnType<typeof createDesktopStore>;
const photoIds = () => store.getState().notebook.data.photos.map((each) => each.addedAt);
const header = () => screen.queryByRole("button", { name: /^\W*Photos without a place/ });

// The data as the website's slices keep it.
function loadData(tasks: unknown[], mapList: unknown[]) {
    store.dispatch({ type: fetchQuests.fulfilled.type, payload: { tasks, achievements: [], prestige: [] } });
    store.dispatch({ type: fetchMaps.fulfilled.type, payload: { maps: mapList, mobs: [] } });
}

function show(photos: Photo[]) {
    for (const each of photos) store.dispatch(photoAdded(each));
    return render(
        <Provider store={store}>
            <LostPhotos />
        </Provider>,
    );
}

beforeEach(() => {
    store = createDesktopStore();
    loadData(quests, maps);
});
afterEach(cleanup);

test("lists lost photos by place and removes them", () => {
    show([
        photo(1, extract(10), "Gate 3"),
        photo(2, { kind: "quest", questId: "gone" }, "Old quest"),
        // The same pin, 1 cm away as on the other variant of the map.
        photo(3, extract(10.01), "Gate 3"),
        photo(4, extract(90), ""),
        photo(5, { kind: "quest", questId: "q1" }, "Debut"),
    ]);
    expect(header()?.textContent).toContain("Photos without a place (4)");
    expect(screen.queryByText("Old quest")).toBeNull(); // closed at first
    fireEvent.click(header()!);

    const titles = [...document.querySelectorAll(".desktop-lost-place")].map((title) => title.textContent);
    expect(titles).toEqual(["Factory · Gate 3", "Factory · Unknown place", "Old quest"]);
    expect(screen.getAllByRole("button", { name: /^Photo \d of 2: Factory · Gate 3$/ })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "+ Photo" })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Remove photo" })[0]);
    expect(photoIds()).toEqual([2, 3, 4, 5]);
    expect(header()?.textContent).toContain("(3)");
    // Open as before when the last one is brought back.
    for (let left = 3; left > 0; left--) {
        fireEvent.click(screen.getAllByRole("button", { name: "Remove photo" })[0]);
    }
    expect(header()).toBeNull();
    act(() => void store.dispatch(photoRestored()));
    expect(screen.getByText("Old quest")).toBeTruthy();
});

test("the focus goes to the next photo of the place", () => {
    show([photo(1, extract(10), "Gate 3"), photo(2, extract(90), "Gate 0"), photo(3, extract(10), "Gate 3")]);
    fireEvent.click(header()!);
    const crosses = () => screen.getAllByRole("button", { name: "Remove photo" });
    fireEvent.click(crosses()[1]);
    expect(photoIds()).toEqual([2, 3]);
    expect(document.activeElement).toBe(crosses()[1]);
});

test("shows nothing when every place is there", () => {
    const { container } = show([
        photo(1, { kind: "quest", questId: "q1" }, "Debut"),
        photo(2, extract(spot.x), "Gate 3"),
    ]);
    expect(container.innerHTML).toBe("");
});

test("shows nothing while the data hasn't loaded", () => {
    store = createDesktopStore();
    const { container } = show([
        photo(1, { kind: "quest", questId: "gone" }, "Old quest"),
        photo(2, extract(10), "Gate 3"),
    ]);
    expect(container.innerHTML).toBe("");
});

const ownPin: OwnPin = {
    id: "own-1",
    map: "factory",
    name: "Dark corner",
    floor: null,
    spot: { x: 1, z: 2 },
    ...defaultLook,
};
const ofOwnPin = (n: number, pinId = ownPin.id) => photo(n, { kind: "ownPin", pinId, map: "factory" }, "Dark corner");

test("a deleted pin's photos are listed under its map and name, until Undo", () => {
    store.dispatch(pinsLoaded([ownPin]));
    show([ofOwnPin(1), ofOwnPin(2)]);
    expect(header()).toBeNull();
    act(() => void store.dispatch(pinDeleted(ownPin.id)));
    fireEvent.click(header()!);
    expect(screen.getAllByRole("button", { name: /^Photo \d of 2: Factory · Dark corner$/ })).toHaveLength(2);
    act(() => void store.dispatch(pinRestored()));
    expect(header()).toBeNull();
});

// The order the parts of the file arrive in must not show photos as lost for a moment.
test("an own pin's photo isn't lost before the pins were loaded", () => {
    show([ofOwnPin(1), ofOwnPin(2, "gone")]);
    expect(header()).toBeNull();
    act(() => void store.dispatch(pinsLoaded([ownPin])));
    expect(header()?.textContent).toContain("(1)");
});
