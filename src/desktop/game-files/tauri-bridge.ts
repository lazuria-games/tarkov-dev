import { convertFileSrc, invoke } from "@tauri-apps/api/core";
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

// Looks inside an exported .zip without writing anything; photos are the ids it holds.
// Rejects with "not-a-progress-archive".
export async function readProgressArchive(bytes: Uint8Array): Promise<{ progress: string; photos: string[] }> {
    const archive = await invoke<{ progress: string; photos: string[] }>("read_progress_archive", bytes);
    return { progress: archive.progress, photos: archive.photos.map((name) => name.replace(/\.webp$/, "")) };
}

// Writes the photos of an exported .zip to the app's photos folder.
export function importPhotos(bytes: Uint8Array): Promise<void> {
    return invoke("import_photos", bytes);
}
