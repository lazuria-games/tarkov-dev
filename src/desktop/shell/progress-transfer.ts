import { importPhotos, pickProgressFile } from "../game-files/tauri-bridge";
import { type PersistedFile, parseProgressFile, ProgressFileError } from "../persistence";
import { errorMessage, sentence } from "./error-text";

// What the player picked to replace the progress with. `archive` is true for a .zip, whose photos
// Rust takes out later; a .json has none. `missing` counts the listed photos the archive lacks.
export type PickedProgress = { file: PersistedFile; archive: boolean; missing: number };

const NOT_AN_EXPORT = "This file is not a progress export from this app, or it is damaged.";
const DAMAGED_PHOTO = "A photo in the file is damaged.";

// What the commands for a picked file reject with. Anything else is the system's own message.
const REASONS: Record<string, string> = {
    "not-a-progress-archive": NOT_AN_EXPORT,
    "too-big": "A photo in the file is too large.",
    "not-webp": DAMAGED_PHOTO,
    "damaged-photo": DAMAGED_PHOTO,
    "file-gone": "The file is no longer there.",
    "file-changed": "The file changed after you picked it. Pick it again.",
    "nothing-picked": "The app no longer knows which file you picked. Pick it again.",
};

function plainError(error: unknown): Error {
    const message = errorMessage(error);
    return new Error(REASONS[message] ?? sentence(message));
}

function parseProgress(text: string): PersistedFile {
    try {
        return parseProgressFile(text);
    } catch (error) {
        throw error instanceof ProgressFileError && error.kind === "damaged" ? new Error(NOT_AN_EXPORT) : error;
    }
}

// Lets the player pick a file and reads it without changing anything. Null when they cancelled.
// Throws an Error whose message can be shown to the player.
export async function pickProgress(): Promise<PickedProgress | null> {
    const picked = await pickProgressFile().catch((error) => {
        throw plainError(error);
    });
    if (!picked) {
        return null;
    }
    const progress = parseProgress(picked.progress);
    if (!picked.photos) {
        // Listed without their files, they would all show as not found.
        return { file: { ...progress, photos: [] }, archive: false, missing: 0 };
    }
    const held = new Set(picked.photos);
    const missing = progress.photos.filter((photo) => !photo.onlineOnly && !held.has(photo.id)).length;
    return { file: progress, archive: true, missing };
}

// Puts the photos of the archive picked last in the app's folder, all of them or none. Throws as above.
export async function bringInPhotos(): Promise<void> {
    await importPhotos().catch((error) => {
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
