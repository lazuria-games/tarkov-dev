import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";

import type { Photo, PhotoPlace } from "../notebook/types";
import { createDesktopStore } from "../store";
import { addPhoto, fullAddress, readClipboard } from "./add-photo";

const savePhoto = rs.hoisted(() => rs.fn<(id: string, bytes: Uint8Array) => Promise<void>>());
rs.mock("../game-files/tauri-bridge", () => ({ savePhoto }));

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 \0\0\0\0\0");
const FULL = "https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/a/ab/X.png/revision/latest?cb=1";
const THUMBNAIL = FULL.replace("latest?", "latest/scale-to-width-down/300?");
const NOT_AN_IMAGE_ADDRESS = "This address is not an image. On the wiki, open the photo and copy the image's address.";
const place: PhotoPlace = { kind: "quest", questId: "5936d90786f7742b1420ba5b" };

const fetchFake = rs.fn<(address: string, options: RequestInit) => Promise<Response>>();
const decode = rs.fn<(image: Blob) => Promise<unknown>>();
// Which addresses show in an <img>, and the images made.
let shown: string[] = [];
let images: FakeImage[] = [];

class FakeImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    referrerPolicy = "";
    policyAtStart: string | null = null;
    private address = "";
    constructor() {
        images.push(this);
    }
    get src() {
        return this.address;
    }
    set src(address: string) {
        this.address = address;
        if (address === "") return;
        this.policyAtStart = this.referrerPolicy;
        if (address.includes("never-answers")) return;
        queueMicrotask(() => (shown.includes(address) ? this.onload?.() : this.onerror?.()));
    }
}

const clipboard = (files: File[], text = "") =>
    ({ files, getData: (type: string) => (type === "text/plain" ? text : "") }) as unknown as DataTransfer;

let store: ReturnType<typeof createDesktopStore>;
const photos = (): Photo[] => store.getState().notebook.data.photos;
const add = (source: Blob | string, addedAt?: number) => addPhoto(source, place, "Debut", store, addedAt);

beforeEach(() => {
    store = createDesktopStore();
    shown = [];
    images = [];
    savePhoto.mockReset().mockResolvedValue(undefined);
    fetchFake.mockReset().mockImplementation(async () => new Response(WEBP));
    decode.mockReset().mockResolvedValue({ width: 800, height: 600, close: () => {} });
    rs.stubGlobal("fetch", fetchFake);
    rs.stubGlobal("createImageBitmap", decode);
    rs.stubGlobal("Image", FakeImage);
});

afterEach(() => {
    rs.unstubAllGlobals();
    rs.restoreAllMocks();
    rs.useRealTimers();
});

test("the clipboard's image wins over its text", () => {
    const image = new File([WEBP], "image.png", { type: "image/png" });
    expect(readClipboard(clipboard([image], FULL))).toEqual({ images: [image] });
});

test("several images are all taken", () => {
    // Windows gives no type for endings it doesn't know; the content decides later.
    const files = [new File([WEBP], "a.png", { type: "image/png" }), new File([WEBP], "b.webp")];
    expect(readClipboard(clipboard(files))).toEqual({ images: files });
});

test("only one web address alone counts as an address", () => {
    expect(readClipboard(clipboard([], `  ${FULL}\n`))).toEqual({ address: FULL });
    for (const text of [
        "",
        "a note",
        `see ${FULL}`,
        `${FULL}\n${FULL}`,
        "static.wikia.nocookie.net/X.png",
        "file:///C:/Users/me/X.png",
        "data:image/png;base64,AAAA",
        "javascript:alert(1)",
    ]) {
        expect(readClipboard(clipboard([], text))).toBeNull();
    }
});

test("a thumbnail's address becomes the full photo's", () => {
    expect(fullAddress(THUMBNAIL)).toBe(FULL);
    expect(fullAddress(THUMBNAIL.replace("?cb=1", ""))).toBe(FULL.replace("?cb=1", ""));
    expect(fullAddress(FULL)).toBe(FULL);
    const other = "https://example.com/X.png?from=/scale-to-width-down/300";
    expect(fullAddress(other)).toBe(other);
});

test("a pasted image is saved and listed with its place", async () => {
    rs.spyOn(Date, "now").mockReturnValue(1000);
    await add(new File([WEBP], "a.webp"));
    const [photo] = photos();
    expect(photo).toEqual({ id: photo.id, place, placeName: "Debut", addedAt: 1000 });
    expect(photo.id).toMatch(/^[0-9a-f-]{36}$/);
    const [id, bytes] = savePhoto.mock.calls[0];
    expect(id).toBe(photo.id);
    expect([...bytes]).toEqual([...WEBP]);
});

test("photos keep the order they were pasted in, whichever is ready first", async () => {
    let finishFirst = () => {};
    savePhoto.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    const first = add(new File([WEBP], "a.webp"), 1000);
    await rs.waitFor(() => expect(savePhoto).toHaveBeenCalledTimes(1));
    await add(new File([WEBP], "b.webp"), 1001);
    finishFirst();
    await first;
    expect(photos().map((photo) => photo.addedAt)).toEqual([1000, 1001]);
});

test("asks the site without saying who asks", async () => {
    await add(THUMBNAIL);
    expect(fetchFake).toHaveBeenCalledTimes(1);
    const [address, options] = fetchFake.mock.calls[0];
    expect(address).toBe(FULL);
    expect(options).toMatchObject({ referrerPolicy: "no-referrer", credentials: "omit" });
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(photos()).toMatchObject([{ address: FULL }]);
    expect(photos()[0]).not.toHaveProperty("onlineOnly");
});

test("a site that doesn't allow copies gives an online only photo", async () => {
    const address = "https://example.com/photo.jpg";
    shown = [address];
    fetchFake.mockRejectedValue(new TypeError("Failed to fetch"));
    await add(address);
    expect(photos()).toMatchObject([{ address, onlineOnly: true }]);
    expect(images[0].policyAtStart).toBe("no-referrer");
    expect(savePhoto).not.toHaveBeenCalled();
});

test("an error status is tried as an online only photo too", async () => {
    const address = "https://example.com/photo.jpg";
    shown = [address];
    fetchFake.mockResolvedValue(new Response("Forbidden", { status: 403 }));
    await add(address);
    expect(photos()).toMatchObject([{ address, onlineOnly: true }]);
});

test("a web page is not an image", async () => {
    const page = "https://escapefromtarkov.fandom.com/wiki/Debut";
    // The wiki's pages don't allow copies.
    fetchFake.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(add(page)).rejects.toThrow(NOT_AN_IMAGE_ADDRESS);
    // Another site's may.
    fetchFake.mockResolvedValueOnce(new Response("<html></html>"));
    decode.mockRejectedValueOnce(new DOMException("No image", "InvalidStateError"));
    await expect(add(page)).rejects.toThrow(NOT_AN_IMAGE_ADDRESS);
    expect(photos()).toEqual([]);
});

test("an image that can be shown but not decoded is online only", async () => {
    const address = "https://example.com/map.svg";
    shown = [address];
    fetchFake.mockResolvedValue(new Response("<svg/>"));
    decode.mockRejectedValue(new DOMException("No image", "InvalidStateError"));
    await add(address);
    expect(photos()).toMatchObject([{ address, onlineOnly: true }]);
    expect(savePhoto).not.toHaveBeenCalled();
});

test("text that is no web address never leaves the app", async () => {
    for (const text of ["customs.png", "file:///C:/X.png", "data:image/png;base64,AAAA"]) {
        await expect(add(text)).rejects.toThrow(NOT_AN_IMAGE_ADDRESS);
    }
    expect(fetchFake).not.toHaveBeenCalled();
    expect(images).toEqual([]);
});

test("a pasted file that is no image says so", async () => {
    decode.mockRejectedValue(new DOMException("No image", "InvalidStateError"));
    await expect(add(new File(["hello"], "notes.txt"))).rejects.toThrow("This is not an image.");
    expect(photos()).toEqual([]);
});

test("a photo announced as over 50 MB is not downloaded", async () => {
    const response = new Response(WEBP, { headers: { "content-length": String(50 * 1024 * 1024 + 1) } });
    const blob = rs.spyOn(response, "blob");
    fetchFake.mockResolvedValue(response);
    await expect(add(FULL)).rejects.toThrow("The photo is over 50 MB.");
    expect(blob).not.toHaveBeenCalled();
    expect(images).toEqual([]); // nor shown from its address
    expect(photos()).toEqual([]);
});

test("an address that doesn't answer is given up on", async () => {
    const abort = new AbortController();
    const timeout = rs.spyOn(AbortSignal, "timeout").mockReturnValue(abort.signal);
    fetchFake.mockImplementation(
        (_address, { signal }) =>
            new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(signal.reason))),
    );
    const added = add(FULL);
    abort.abort(new DOMException("signal timed out", "TimeoutError"));
    await expect(added).rejects.toThrow("The address took too long to answer.");
    expect(timeout).toHaveBeenCalledWith(30000);
    expect(images).toEqual([]);
    expect(photos()).toEqual([]);
});

test("an online only photo that doesn't answer is given up on", async () => {
    const abort = new AbortController();
    rs.spyOn(AbortSignal, "timeout").mockReturnValue(abort.signal);
    fetchFake.mockRejectedValue(new TypeError("Failed to fetch"));
    const added = add("https://example.com/never-answers.jpg");
    await rs.waitFor(() => expect(images).toHaveLength(1));
    abort.abort(new DOMException("signal timed out", "TimeoutError"));
    await expect(added).rejects.toThrow("The address took too long to answer.");
    expect(images[0].src).toBe("");
    expect(photos()).toEqual([]);
});

test("a photo is listed only after it was saved", async () => {
    let fail: (reason: string) => void = () => {};
    savePhoto.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
    const added = add(new File([WEBP], "a.webp"));
    await rs.waitFor(() => expect(savePhoto).toHaveBeenCalled());
    expect(photos()).toEqual([]);
    // Tauri rejects with plain text.
    fail("There is not enough space on the disk. (os error 112)");
    await expect(added).rejects.toThrow(
        "The photo could not be saved: There is not enough space on the disk. (os error 112).",
    );
    expect(photos()).toEqual([]);
});
