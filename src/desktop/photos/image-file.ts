export const MAX_SIDE = 2560;
export const MAX_BYTES = 50 * 1024 * 1024;
const QUALITY = 0.9;

export class PhotoError extends Error {} // its message can be shown to the player

// Apart from the others because an address that is no image gets a message of its own.
export class NotAnImageError extends PhotoError {
    constructor() {
        super("This is not an image.");
    }
}

export const tooBig = () => new PhotoError("The photo is over 50 MB.");

// True for a still WebP within MAX_SIDE: encoding it again would only lose quality.
export function keepsItsBytes(bytes: Uint8Array, width: number, height: number): boolean {
    const textAt = (start: number) => String.fromCharCode(...bytes.subarray(start, start + 4));
    if (textAt(0) !== "RIFF" || textAt(8) !== "WEBP" || Math.max(width, height) > MAX_SIDE) {
        return false;
    }
    const animated = textAt(12) === "VP8X" && (bytes[20] & 0x02) !== 0;
    return !animated;
}

export function fittedSize(width: number, height: number): { width: number; height: number } {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const fit = (side: number) => Math.max(1, Math.round(side * scale));
    return { width: fit(width), height: fit(height) };
}

async function encode(bitmap: ImageBitmap): Promise<Uint8Array> {
    const canvas = document.createElement("canvas");
    const { width, height } = fittedSize(bitmap.width, bitmap.height);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context) {
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, 0, 0, width, height);
    }
    const blob = context && (await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", QUALITY)));
    if (!blob) {
        throw new Error("the image could not be converted"); // e.g. out of memory
    }
    return new Uint8Array(await blob.arrayBuffer());
}

async function convert(image: Blob): Promise<Uint8Array> {
    const bitmap = await createImageBitmap(image).catch(() => {
        throw new NotAnImageError();
    });
    try {
        const bytes = new Uint8Array(await image.arrayBuffer());
        return keepsItsBytes(bytes, bitmap.width, bitmap.height) ? bytes : await encode(bitmap);
    } finally {
        bitmap.close();
    }
}

// Settles when the last image asked for is done.
let queue: Promise<void> = Promise.resolve();

// The WebP to save for an image of any format the window can show. Its content decides, not its
// declared type, which can be missing or wrong. One image at a time: decoded, a wide screenshot
// holds about 30 MB, and the game needs the memory.
export async function toPhoto(image: Blob): Promise<Uint8Array> {
    if (image.size > MAX_BYTES) {
        throw tooBig();
    }
    const photo = queue.then(() => convert(image));
    const done = () => {};
    queue = photo.then(done, done); // a failure doesn't stop the next
    return photo;
}
