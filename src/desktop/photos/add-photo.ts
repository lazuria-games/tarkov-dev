import type { Store } from "@reduxjs/toolkit";

import { savePhoto } from "../game-files/tauri-bridge";
import { photoAdded } from "../notebook/notebookSlice";
import type { PhotoPlace } from "../notebook/types";
import { errorMessage, sentence } from "../shell/error-text";
import { isWebAddress } from "../shell/web-address";
import type { DesktopRootState } from "../store";
import { MAX_BYTES, NotAnImageError, PhotoError, toPhoto, tooBig } from "./image-file";

const TIMEOUT_MS = 30000;
const NOT_AN_IMAGE_ADDRESS = "This address is not an image. On the wiki, open the photo and copy the image's address.";

export type Pasted = { images: File[] } | { address: string } | null;

// Images win; an address only when it is a web address. Every file counts as an image here: Windows
// gives no type for endings it doesn't know, so toPhoto looks at the content.
export function readClipboard(data: DataTransfer): Pasted {
    if (data.files.length > 0) {
        return { images: Array.from(data.files) };
    }
    const text = data.getData("text/plain").trim();
    // URL would take two addresses on two lines for one.
    return !/\s/.test(text) && isWebAddress(text) ? { address: text } : null;
}

// The wiki's thumbnails have the full photo's address plus "/scale-to-width-down/<n>".
export function fullAddress(address: string): string {
    return address.replace(/^([^?#]*)\/scale-to-width-down\/\d+(?=[/?#]|$)/, "$1");
}

const tooSlow = () => new PhotoError("The address took too long to answer.");

// The image at an address, or null when the site doesn't let it be copied.
async function download(address: string): Promise<Blob | null> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
        const response = await fetch(address, { referrerPolicy: "no-referrer", credentials: "omit", signal });
        if (!response.ok) {
            return null;
        }
        if (Number(response.headers.get("content-length")) > MAX_BYTES) {
            void response.body?.cancel(); // or it goes on downloading
            throw tooBig();
        }
        return await response.blob();
    } catch (error) {
        if (signal.aborted) {
            throw tooSlow();
        }
        if (error instanceof PhotoError) {
            throw error;
        }
        return null;
    }
}

// Whether an <img> can show the address: that needs no leave from the site. It has a time of its
// own: a downloaded image may have waited long for its turn to be decoded.
function showsAsImage(address: string): Promise<boolean> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.referrerPolicy = "no-referrer"; // before the address, which starts the request
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        signal.addEventListener("abort", () => {
            reject(tooSlow());
            image.src = ""; // stops the request
        });
        image.src = address;
    });
}

// The bytes to save, or null for a photo that can only be shown from its address.
async function photoFrom(address: string): Promise<Uint8Array | null> {
    // Anything else would be looked for in the app itself.
    if (!isWebAddress(address)) {
        throw new NotAnImageError();
    }
    const image = await download(address);
    if (image) {
        try {
            return await toPhoto(image);
        } catch (error) {
            if (!(error instanceof NotAnImageError)) {
                throw error;
            }
            // Some images can only be shown, such as SVG.
        }
    }
    if (!(await showsAsImage(address))) {
        throw new NotAnImageError();
    }
    return null;
}

// Adds a photo to a place. It needs nothing of who asked, so closing a popup or a row meanwhile
// doesn't lose it. Rejects with a PhotoError. Photos added together need times of their own, which
// keep them in order.
export async function addPhoto(
    source: Blob | string,
    place: PhotoPlace,
    placeName: string,
    store: Store<DesktopRootState>,
    addedAt = Date.now(),
): Promise<void> {
    const id = crypto.randomUUID();
    try {
        if (typeof source !== "string") {
            await savePhoto(id, await toPhoto(source));
            store.dispatch(photoAdded({ id, place, placeName, addedAt }));
            return;
        }
        const address = fullAddress(source);
        const bytes = await photoFrom(address);
        if (bytes) {
            await savePhoto(id, bytes);
        }
        store.dispatch(photoAdded({ id, place, placeName, address, ...(!bytes && { onlineOnly: true }), addedAt }));
    } catch (error) {
        if (error instanceof NotAnImageError && typeof source === "string") {
            throw new PhotoError(NOT_AN_IMAGE_ADDRESS);
        }
        throw error instanceof PhotoError
            ? error
            : new PhotoError(`The photo could not be saved: ${sentence(errorMessage(error))}`);
    }
}
