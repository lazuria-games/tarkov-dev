import { invoke } from "@tauri-apps/api/core";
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

// Writes a new .json file in the user's Downloads folder and resolves with its full path.
// Rejects with "bad-file-name" when fileName is not a plain *.json name.
export function exportProgress(fileName: string, contents: string): Promise<string> {
    return invoke("export_progress", { fileName, contents });
}
