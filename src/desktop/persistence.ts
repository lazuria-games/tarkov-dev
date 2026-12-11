import { loadState, saveState } from "./game-files/tauri-bridge";

export type DesktopSettings = { logsDir: string };

export const DEFAULT_LOGS_DIR = "C:\\Battlestate Games\\Escape from Tarkov\\Logs";

const FILE_VERSION = 1;

// Reads the state file's text; anything missing or malformed falls back to the defaults.
export function parsePersisted(text: string | null): DesktopSettings {
    const defaults: DesktopSettings = { logsDir: DEFAULT_LOGS_DIR };
    if (!text) {
        return defaults;
    }
    try {
        const logsDir = JSON.parse(text)?.settings?.logsDir;
        return typeof logsDir === "string" && logsDir.trim() !== "" ? { logsDir } : defaults;
    } catch {
        return defaults;
    }
}

export function serializePersisted(settings: DesktopSettings): string {
    return JSON.stringify({ version: FILE_VERSION, settings }, null, 1);
}

export async function loadDesktopSettings(): Promise<DesktopSettings> {
    return parsePersisted(await loadState());
}

export function saveDesktopSettings(settings: DesktopSettings): Promise<void> {
    return saveState(serializePersisted(settings));
}
