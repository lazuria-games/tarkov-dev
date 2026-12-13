import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";

import { fittedSize, keepsItsBytes, MAX_BYTES, NotAnImageError, PhotoError, toPhoto } from "./image-file";

// jsdom's blobs can't be read this way.
Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(this);
    });
};

const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
const ANIMATED = 0x02;
const ALPHA = 0x10;

// The start of a WebP file: simple (no flags), or extended with its flags in byte 20.
function webp(flags?: number): Uint8Array<ArrayBuffer> {
    const chunk = flags === undefined ? [...ascii("VP8 "), 0, 0, 0, 0, 0x02] : [...ascii("VP8X"), 10, 0, 0, 0, flags];
    return new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...chunk]);
}
const PNG = new Uint8Array([0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a, ...new Array<number>(20).fill(0)]);
const ENCODED = webp();

// jsdom has neither a decoder nor a canvas.
const decode = rs.fn<(image: Blob) => Promise<ImageBitmap>>();
const close = rs.fn();
const draw = rs.fn();
const encode = rs.fn();
const bitmap = (width: number, height: number) => ({ width, height, close }) as unknown as ImageBitmap;

beforeEach(() => {
    rs.stubGlobal("createImageBitmap", decode);
    rs.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: draw } as never);
    rs.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, ...as) {
        encode(this.width, this.height, ...as);
        done(new Blob([ENCODED]));
    });
});

afterEach(() => {
    rs.unstubAllGlobals();
    rs.restoreAllMocks();
    for (const fake of [decode, close, draw, encode]) fake.mockReset();
});

test("fits the longest side", () => {
    expect(fittedSize(5120, 1440)).toEqual({ width: 2560, height: 720 });
    expect(fittedSize(1440, 5120)).toEqual({ width: 720, height: 2560 });
    expect(fittedSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fittedSize(1, 9000)).toEqual({ width: 1, height: 2560 });
});

test("a still WebP within the limits keeps its bytes", () => {
    expect(keepsItsBytes(webp(), 2560, 1440)).toBe(true);
    expect(keepsItsBytes(webp(ALPHA), 800, 600)).toBe(true);
    expect(keepsItsBytes(webp(ANIMATED | ALPHA), 800, 600)).toBe(false);
    expect(keepsItsBytes(webp(), 2561, 1440)).toBe(false);
    expect(keepsItsBytes(webp(), 800, 2561)).toBe(false);
    expect(keepsItsBytes(PNG, 800, 600)).toBe(false);
});

test("a WebP that fits is not encoded again", async () => {
    decode.mockResolvedValue(bitmap(800, 600));
    const bytes = webp(ALPHA);
    expect(await toPhoto(new Blob([bytes]))).toEqual(bytes);
    expect(encode).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
});

test("a wide screenshot becomes a WebP that fits", async () => {
    const image = bitmap(5120, 1440);
    decode.mockResolvedValue(image);
    expect(await toPhoto(new Blob([PNG], { type: "image/png" }))).toEqual(ENCODED);
    expect(draw).toHaveBeenCalledWith(image, 0, 0, 2560, 720);
    expect(encode).toHaveBeenCalledWith(2560, 720, "image/webp", 0.9);
    expect(close).toHaveBeenCalledTimes(1);
});

test("the content decides what an image is, not its declared type", async () => {
    decode.mockResolvedValue(bitmap(800, 600));
    expect(await toPhoto(new Blob([webp()], { type: "text/plain" }))).toEqual(webp());
});

test("refuses more than 50 MB before decoding it", async () => {
    const image = { size: MAX_BYTES + 1 } as Blob;
    const refused = toPhoto(image);
    await expect(refused).rejects.toThrow(new PhotoError("The photo is over 50 MB."));
    expect(decode).not.toHaveBeenCalled();
});

test("what can't be decoded is not an image", async () => {
    decode.mockRejectedValue(new DOMException("The source image could not be decoded.", "InvalidStateError"));
    const refused = toPhoto(new Blob(["hello"]));
    await expect(refused).rejects.toBeInstanceOf(NotAnImageError);
    await expect(refused).rejects.toThrow("This is not an image.");
});

test("images are decoded one at a time, and a failure doesn't stop the next", async () => {
    let finishFirst = () => {};
    decode.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = () => resolve(bitmap(800, 600)))));
    decode.mockRejectedValueOnce(new DOMException("No image", "InvalidStateError"));
    decode.mockResolvedValue(bitmap(800, 600));
    const photos = Promise.allSettled([1, 2, 3].map(() => toPhoto(new Blob([webp()]))));
    await rs.waitFor(() => expect(decode).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(decode).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    finishFirst();
    expect((await photos).map(({ status }) => status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(decode).toHaveBeenCalledTimes(3);
});

test("a failed conversion frees the decoded image too", async () => {
    decode.mockResolvedValue(bitmap(800, 600));
    rs.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(null));
    await expect(toPhoto(new Blob([PNG]))).rejects.toThrow("the image could not be converted");
    expect(close).toHaveBeenCalledTimes(1);
});
