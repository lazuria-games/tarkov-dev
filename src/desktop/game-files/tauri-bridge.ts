import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { documentDir, join } from "@tauri-apps/api/path";

import type { ScreenshotFile } from "../position/types";

// Typed wrappers around the Rust commands in src-tauri/src. Errors reject with the
// command's error string, e.g. "not-found" or "outside-roots".

export function setReadRoots(roots: string[]): Promise<void> {
    return invoke("set_read_roots", { roots });
}

export function listDir(path: string): Promise<string[]> {
    return invoke("list_dir", { path });
}

// Regular files only, sorted by name; modified is epoch milliseconds.
export function listFiles(path: string): Promise<ScreenshotFile[]> {
    return invoke("list_files", { path });
}

// The game's default screenshot folder: Documents\Escape from Tarkov\Screenshots.
export async function defaultScreenshotsDir(): Promise<string> {
    return join(await documentDir(), "Escape from Tarkov", "Screenshots");
}

export function readAppended(path: string, offset: number): Promise<{ text: string; nextOffset: number }> {
    return invoke("read_appended", { path, offset });
}

export function loadState(): Promise<string | null> {
    return invoke("load_state");
}

export function saveState(contents: string): Promise<void> {
    return invoke("save_state", { contents });
}

// Calls the listener when the player closes the window. The window waits up to 2 seconds for closeWindow.
export function onClosing(listener: () => void): Promise<() => void> {
    return listen("closing", listener);
}

export function closeWindow(): Promise<void> {
    return invoke("close_window");
}

// Copies progress.json to progress.v<version>.json before a newer format replaces it.
export function keepOldProgress(version: number): Promise<void> {
    return invoke("keep_old_progress", { version });
}

// A photo's file name in the app's photos folder. Rust accepts no other names.
export const photoFileName = (id: string): string => `${id}.webp`;

export function photoUrl(id: string): string {
    return convertFileSrc(photoFileName(id), "photo");
}

// Saves a WebP image. A photo that is already there stays as it is. Rejects with
// "bad-photo-name", "not-webp", "too-big" or the system's message.
export function savePhoto(id: string, bytes: Uint8Array): Promise<void> {
    return invoke("save_photo", bytes, { headers: { "photo-name": photoFileName(id) } });
}

// Deletes the photo files that neither progress.json nor its backup lists.
export function cleanPhotos(): Promise<void> {
    return invoke("clean_photos");
}

// Writes a new .zip in the user's Downloads folder, with the progress and the named photos.
// Resolves with its full path and how many photos had no file. Rejects with "bad-file-name"
// when fileName is not a plain *.zip name.
export function exportProgress(
    fileName: string,
    contents: string,
    photoIds: string[],
): Promise<{ path: string; missing: number }> {
    return invoke("export_progress", { fileName, contents, photos: photoIds.map(photoFileName) });
}

// Lets the player pick an exported .zip or a .json, whose bytes stay in Rust: the page could pass
// hundreds of MB only by stopping the window. Resolves with the progress text and the ids of the
// photos the .zip holds, null for a .json; null when the player cancelled. Rejects with
// "not-a-progress-archive", "file-gone" or the system's message.
export async function pickProgressFile(): Promise<{ progress: string; photos: string[] | null } | null> {
    const picked = await invoke<{ progress: string; photos: string[] | null } | null>("pick_progress_file");
    return picked && { ...picked, photos: picked.photos?.map((name) => name.replace(/\.webp$/, "")) ?? null };
}

// Writes the photos of the .zip picked last to the app's photos folder, all of them or none. Rejects
// with "nothing-picked", "file-gone", "file-changed", "too-big", "not-webp", "damaged-photo" or the
// system's message.
export function importPhotos(): Promise<void> {
    return invoke("import_photos");
}
