import { importPhotos, readProgressArchive } from "../game-files/tauri-bridge";
import { type PersistedFile, parseProgressFile, ProgressFileError } from "../persistence";
import { errorMessage, sentence } from "./error-text";

// What the player picked to replace the progress with. `archive` is the whole .zip, for taking its
// photos out later; a .json has none. `missing` counts the listed photos the archive lacks.
export type PickedProgress = { file: PersistedFile; archive: Uint8Array | null; missing: number };

// Rust's own limit for the progress of an archive. Checked by size, before anything is read.
const MAX_PROGRESS_BYTES = 16 * 1024 * 1024;

// The window can't read a file of 2 GiB into memory; this much still works (measured in Edge 159).
export const MAX_ARCHIVE_BYTES = 2 ** 31 - 2 * 1024 * 1024;

const NOT_AN_EXPORT = "This file is not a progress export from this app, or it is damaged.";
const DAMAGED_PHOTO = "A photo in the file is damaged.";

// What the archive commands reject with. Anything else is the system's own message.
const REASONS: Record<string, string> = {
    "not-a-progress-archive": NOT_AN_EXPORT,
    "too-big": "A photo in the file is too large.",
    "not-webp": DAMAGED_PHOTO,
    "damaged-photo": DAMAGED_PHOTO,
};

function plainError(error: unknown): Error {
    const message = errorMessage(error);
    return new Error(REASONS[message] ?? sentence(message));
}

// Every .zip starts with these. The name isn't asked: it can be anything after a download.
const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"

function parseProgress(text: string): PersistedFile {
    try {
        return parseProgressFile(text);
    } catch (error) {
        throw error instanceof ProgressFileError && error.kind === "damaged" ? new Error(NOT_AN_EXPORT) : error;
    }
}

// Reads the file without changing anything. Throws an Error whose message can be shown to the player.
export async function readPickedFile(file: File): Promise<PickedProgress> {
    const zip = isZip(new Uint8Array(await file.slice(0, 2).arrayBuffer()));
    if (file.size > (zip ? MAX_ARCHIVE_BYTES : MAX_PROGRESS_BYTES)) {
        throw new Error(zip ? "This file is too large to import." : NOT_AN_EXPORT);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!zip) {
        const progress = parseProgress(new TextDecoder().decode(bytes));
        // Listed without their files, they would all show as not found.
        return { file: { ...progress, photos: [] }, archive: null, missing: 0 };
    }
    const archive = await readProgressArchive(bytes).catch((error) => {
        throw plainError(error);
    });
    const progress = parseProgress(archive.progress);
    const held = new Set(archive.photos);
    const missing = progress.photos.filter((photo) => !photo.onlineOnly && !held.has(photo.id)).length;
    return { file: progress, archive: bytes, missing };
}

// Puts the archive's photos in the app's folder, all of them or none. Throws as above.
export async function bringInPhotos(archive: Uint8Array): Promise<void> {
    await importPhotos(archive).catch((error) => {
        throw plainError(error);
    });
}

// Follows "Saved to …." and the like: the photos an export could not take along.
export function missingText(missing: number): string {
    if (missing === 0) {
        return "";
    }
    return missing === 1
        ? " 1 photo was missing and is not in it."
        : ` ${missing} photos were missing and are not in it.`;
}
