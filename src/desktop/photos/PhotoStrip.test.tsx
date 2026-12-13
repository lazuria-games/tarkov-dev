import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, useSelector } from "react-redux";

import { notebookLoaded, photoAdded, photoRemoved, photosAllowed } from "../notebook/notebookSlice";
import type { Photo, PhotoPlace } from "../notebook/types";
import { createDesktopStore, type DesktopRootState } from "../store";
import PhotoStrip from "./PhotoStrip";

const savePhoto = rs.hoisted(() => rs.fn<(id: string, bytes: Uint8Array) => Promise<void>>());
rs.mock("../game-files/tauri-bridge", () => ({
    savePhoto,
    photoUrl: (id: string) => `http://photo.localhost/${id}.webp`,
}));

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0");
const ADDRESS = "https://static.wikia.nocookie.net/e/images/a/ab/X.png/revision/latest?cb=1";
const NOT_AN_IMAGE_ADDRESS = "This address is not an image. On the wiki, open the photo and copy the image's address.";
const place: PhotoPlace = { kind: "quest", questId: "5936d90786f7742b1420ba5b" };
const photo = (n: number, more: Partial<Photo> = {}): Photo => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    place,
    placeName: "Debut",
    addedAt: n,
    ...more,
});

const fetchFake = rs.fn<(address: string) => Promise<Response>>();
const decode = rs.fn<(image: Blob) => Promise<unknown>>();
let store: ReturnType<typeof createDesktopStore>;
const photos = () => store.getState().notebook.data.photos;

beforeEach(() => {
    store = createDesktopStore();
    store.dispatch(photosAllowed());
    savePhoto.mockReset().mockResolvedValue(undefined);
    fetchFake.mockReset().mockImplementation(async () => new Response(WEBP));
    decode.mockReset().mockResolvedValue({ width: 800, height: 600, close: () => {} });
    rs.stubGlobal("fetch", fetchFake);
    rs.stubGlobal("createImageBitmap", decode);
});

afterEach(() => {
    cleanup();
    Reflect.deleteProperty(document, "fullscreenElement");
    rs.unstubAllGlobals();
});

// Every photo of the store, as if all were of this place.
function Strip({ where = place }: { where?: PhotoPlace | null }) {
    const all = useSelector((root: DesktopRootState) => root.notebook.data.photos);
    return <PhotoStrip place={where ?? undefined} placeName="Debut" photos={all} />;
}
const show = (strip = <Strip />) => render(<Provider store={store}>{strip}</Provider>);

const addButton = () => screen.getByRole("button", { name: "+ Photo" }) as HTMLButtonElement;
const field = () => screen.getByLabelText("Paste an image or its address") as HTMLInputElement;
const noField = () => screen.queryByLabelText("Paste an image or its address") === null;
const thumbnails = () => screen.queryAllByRole("button", { name: /^Photo \d+ of \d+: Debut$/ });
const crosses = () => screen.getAllByRole("button", { name: "Remove photo" });
const boxes = () => screen.queryAllByText("Adding…");
const image = (name = "a.webp") => new File([WEBP], name);
// False when the field took the paste itself, so nothing is typed.
const paste = (files: File[], text = "") => fireEvent.paste(field(), { clipboardData: { files, getData: () => text } });
const openField = () => {
    fireEvent.click(addButton());
    return field();
};

test("pasting an image adds it and leaves the field ready for the next", async () => {
    show();
    expect(noField()).toBe(true);
    openField();
    expect(document.activeElement).toBe(field());
    expect(paste([image()])).toBe(false);
    expect(boxes()).toHaveLength(1);
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    await waitFor(() => expect(boxes()).toHaveLength(0));
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
    paste([image()]); // the same one again is fine
    await waitFor(() => expect(thumbnails()).toHaveLength(2));
});

test("images pasted together keep their order, each with its box meanwhile", async () => {
    const saves: (() => void)[] = [];
    savePhoto.mockImplementation(() => new Promise((resolve) => saves.push(resolve)));
    show();
    openField();
    paste([image("a.webp"), image("b.webp")]);
    await waitFor(() => expect(saves).toHaveLength(2));
    paste([image("c.webp")]);
    expect(boxes()).toHaveLength(3);
    await waitFor(() => expect(saves).toHaveLength(3));
    const ids = savePhoto.mock.calls.map(([id]) => id);
    await act(async () => saves[1]());
    expect(boxes()).toHaveLength(2);
    expect(thumbnails()).toHaveLength(1);
    await act(async () => {
        saves[0]();
        saves[2]();
    });
    expect(
        photos()
            .map(({ id }) => id)
            .slice(0, 2),
    ).toEqual(ids.slice(0, 2));
    expect(new Set(photos().map(({ addedAt }) => addedAt)).size).toBeGreaterThan(1);
    expect(boxes()).toHaveLength(0);
});

test("a pasted address is added at once, other text is typed", async () => {
    show();
    openField();
    expect(paste([], "X.png")).toBe(true);
    expect(fetchFake).not.toHaveBeenCalled();
    expect(paste([], ADDRESS)).toBe(false);
    await waitFor(() => expect(photos()).toMatchObject([{ address: ADDRESS, place, placeName: "Debut" }]));
    expect(field().value).toBe("");
});

test("an address is added with Enter", async () => {
    show();
    fireEvent.keyDown(openField(), { key: "Enter" });
    expect(boxes()).toHaveLength(0); // nothing typed, nothing tried
    fireEvent.change(field(), { target: { value: ` ${ADDRESS} ` } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(field().value).toBe("");
    await waitFor(() => expect(photos()).toMatchObject([{ address: ADDRESS }]));
    expect(noField()).toBe(false);
});

test("a failure keeps the field open with the reason", async () => {
    show();
    fireEvent.change(openField(), { target: { value: "X.png" } });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect((await screen.findByRole("alert")).textContent).toBe(NOT_AN_IMAGE_ADDRESS);
    expect(field().value).toBe("X.png"); // to put right
    expect(boxes()).toHaveLength(0);
    expect(photos()).toEqual([]);

    paste([image()]);
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
});

test("a failure after the field was closed still shows", async () => {
    savePhoto.mockRejectedValue("disk full");
    show();
    openField();
    paste([image()]);
    fireEvent.keyDown(field(), { key: "Escape" });
    expect((await screen.findByRole("alert")).textContent).toBe("The photo could not be saved: disk full.");
    expect(noField()).toBe(true);
    openField();
    expect(screen.queryByRole("alert")).toBeNull();
});

test("Esc closes the field and nothing else", () => {
    const around = rs.fn();
    document.addEventListener("keydown", around);
    show(
        // What the strip is in: a popup of the map, a quest row.
        <div onKeyDown={around}>
            <Strip />
        </div>,
    );
    fireEvent.keyDown(openField(), { key: "Escape" });
    document.removeEventListener("keydown", around);
    expect(noField()).toBe(true);
    expect(around).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(addButton());
});

test("a photo being added survives its strip", async () => {
    let finish = () => {};
    savePhoto.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const view = show();
    openField();
    paste([image()]);
    await waitFor(() => expect(savePhoto).toHaveBeenCalled());
    view.unmount();
    expect(photos()).toEqual([]);
    finish();
    await waitFor(() => expect(photos()).toMatchObject([{ place, placeName: "Debut" }]));
});

test("a failure after the strip is gone goes to the app's messages, and only then", async () => {
    savePhoto.mockRejectedValue("disk full");
    const view = show();
    openField();
    paste([image()]);
    await screen.findByRole("alert");
    expect(store.getState().notebook.failure).toBeNull();

    paste([image()]);
    view.unmount();
    await waitFor(() => expect(store.getState().notebook.failure).toBe("The photo could not be saved: disk full."));
});

test("a double click on the cross removes one photo", () => {
    for (const n of [1, 2]) store.dispatch(photoAdded(photo(n)));
    show();
    fireEvent.click(crosses()[0], { detail: 1 });
    fireEvent.click(crosses()[0], { detail: 2 }); // the next photo is under the pointer by now
    expect(photos()).toEqual([photo(2)]);
});

test("after a removal the focus goes to the next photo, the one before, then the button", () => {
    for (const n of [1, 2, 3]) store.dispatch(photoAdded(photo(n)));
    show();
    const [first, , last] = crosses();
    fireEvent.click(crosses()[1]);
    expect(document.activeElement).toBe(last);
    fireEvent.click(last);
    expect(document.activeElement).toBe(first);
    // A key held down would go on removing.
    expect(fireEvent.keyDown(first, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(first, { key: "Enter" })).toBe(true);
    fireEvent.click(first);
    expect(document.activeElement).toBe(addButton());
});

test("a removal from elsewhere leaves the focus alone", () => {
    for (const n of [1, 2]) store.dispatch(photoAdded(photo(n)));
    show();
    openField();
    act(() => void store.dispatch(photoRemoved(photo(1).id)));
    expect(thumbnails()).toHaveLength(1);
    expect(document.activeElement).toBe(field());
});

test("a missing photo says so and can be removed", () => {
    store.dispatch(photoAdded(photo(1)));
    store.dispatch(photoAdded(photo(2)));
    show();
    const picture = thumbnails()[0].querySelector("img") as HTMLImageElement;
    expect(picture.getAttribute("src")).toBe(`http://photo.localhost/${photo(1).id}.webp`);
    expect(picture.getAttribute("loading")).toBe("lazy");
    fireEvent.error(picture);
    expect(screen.getByText("Photo not found")).toBeTruthy();
    expect(thumbnails()).toHaveLength(1);
    fireEvent.click(crosses()[0]);
    expect(photos()).toEqual([photo(2)]);
    expect(store.getState().notebook.removed).toEqual(photo(1));
    expect(screen.queryByText("Photo not found")).toBeNull();
});

test("an online only photo says so and shows its address", () => {
    store.dispatch(photoAdded(photo(1)));
    store.dispatch(photoAdded(photo(2, { address: ADDRESS, onlineOnly: true })));
    show();
    expect(screen.getAllByText("online only")).toHaveLength(1);
    const picture = thumbnails()[1].querySelector("img") as HTMLImageElement;
    expect(picture.getAttribute("src")).toBe(ADDRESS);
    expect(picture.getAttribute("referrerpolicy")).toBe("no-referrer");
});

test("without saved progress the button says why it is off", () => {
    store = createDesktopStore();
    show();
    expect(addButton().disabled).toBe(true);
    expect(addButton().title).toBe("Photos are off: progress.json could not be read.");
    act(() => void store.dispatch(notebookLoaded({ notes: {}, photos: [] }))); // old files are being deleted
    expect(addButton().disabled).toBe(true);
    expect(addButton().title).toBe("The app is still starting.");
});

test("without a place photos can only be seen and removed", () => {
    store.dispatch(photoAdded(photo(1)));
    show(<Strip where={null} />);
    expect(screen.queryByRole("button", { name: "+ Photo" })).toBeNull();
    expect(thumbnails()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeTruthy();
});

test("the large view goes through the photos and closes with Esc", () => {
    for (const n of [1, 2, 3]) store.dispatch(photoAdded(photo(n)));
    const around = rs.fn();
    document.addEventListener("keydown", around);
    show(
        <div onKeyDown={around} onClick={around}>
            <Strip />
        </div>,
    );
    fireEvent.click(thumbnails()[1]);
    around.mockClear();
    const large = () => screen.getByRole("dialog").querySelector("img") as HTMLImageElement;
    const shows = (n: number) => expect(large().getAttribute("src")).toContain(photo(n).id);
    shows(2);
    fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
    shows(3);
    fireEvent.keyDown(large(), { key: "ArrowRight" });
    shows(1); // round again
    fireEvent.keyDown(large(), { key: "ArrowLeft" });
    shows(3);
    fireEvent.click(screen.getByRole("button", { name: "Previous photo" }));
    shows(2);
    fireEvent.error(large());
    expect(screen.getByRole("dialog").textContent).toContain("Photo not found");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    shows(3);
    fireEvent.click(large());
    shows(3); // a click on the photo doesn't close it
    fireEvent.keyDown(large(), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    document.removeEventListener("keydown", around);
    expect(around).not.toHaveBeenCalled();
});

test("the large view of one photo has no arrows, and a click outside closes it", () => {
    store.dispatch(photoAdded(photo(1)));
    show();
    fireEvent.click(thumbnails()[0]);
    expect(screen.queryByRole("button", { name: "Next photo" })).toBeNull();
    const outside = document.querySelector(".MuiDialog-container") as HTMLElement;
    // The second click of a double click on the thumbnail.
    fireEvent.mouseDown(outside, { detail: 2 });
    fireEvent.click(outside, { detail: 2 });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.mouseDown(outside);
    fireEvent.click(outside);
    expect(screen.queryByRole("dialog")).toBeNull();
});

// As when the map takes the whole screen or gives it back; jsdom has no full screen.
const fullScreen = (element: Element | null) =>
    act(() => {
        Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
        document.dispatchEvent(new Event("fullscreenchange"));
    });
const LEAVE = "Leave full screen to see it large";

test("in full screen a photo doesn't open large, where it would be unseen and take the focus", () => {
    store.dispatch(photoAdded(photo(1)));
    show();
    expect(thumbnails()[0].title).toBe("");
    fullScreen(document.body);
    openField();
    fireEvent.click(thumbnails()[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(field());
    expect(thumbnails()[0].title).toBe(LEAVE);
    expect(thumbnails()[0].getAttribute("aria-disabled")).toBe("true");

    fullScreen(null);
    expect(screen.queryByRole("dialog")).toBeNull(); // that click isn't remembered
    expect(thumbnails()[0].title).toBe("");
    fireEvent.click(thumbnails()[0]);
    expect(screen.getByRole("dialog")).toBeTruthy();
});

test("a large photo closes when full screen begins", () => {
    store.dispatch(photoAdded(photo(1)));
    show();
    fireEvent.click(thumbnails()[0]);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fullScreen(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(openField()).toBe(document.activeElement);
    fullScreen(null);
    expect(screen.queryByRole("dialog")).toBeNull();
});

test("a photo not found is tried again when the progress is replaced, and not before", () => {
    const missing = () => screen.queryByText("Photo not found");
    store.dispatch(photoAdded(photo(1)));
    show();
    fireEvent.error(thumbnails()[0].querySelector("img") as HTMLImageElement);
    act(() => void store.dispatch(photoAdded(photo(2))));
    act(() => void store.dispatch(photoRemoved(photo(2).id)));
    expect(missing()).toBeTruthy();

    // The import put the file there.
    act(() => void store.dispatch(notebookLoaded({ notes: {}, photos: [photo(1)] })));
    expect(missing()).toBeNull();
    expect(thumbnails()).toHaveLength(1);
    fireEvent.error(thumbnails()[0].querySelector("img") as HTMLImageElement);
    expect(missing()).toBeTruthy();
});
