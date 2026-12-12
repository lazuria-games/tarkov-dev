import type { ScreenshotStatus } from "./position/types";
import type { GameEvent, LogStatus, RaidMapLoaded } from "./game-files/types";
import { DEFAULT_LOGS_DIR, type DesktopSettings } from "./persistence";

export type DesktopState = {
    settings: DesktopSettings;
    raid: { mapKey: string; raw: string; at: string } | null;
    lastUnknownMap: string | null;
    logStatus: LogStatus;
    screenshotStatus: ScreenshotStatus;
};

export type DesktopAction =
    | { type: "settingsLoaded" | "logsDirChanged"; settings: DesktopSettings }
    | { type: "raidEvents"; events: GameEvent[] }
    | { type: "logStatus"; status: LogStatus }
    | { type: "screenshotStatus"; status: ScreenshotStatus };

export const initialDesktopState: DesktopState = {
    settings: { logsDir: DEFAULT_LOGS_DIR, screenshotsDir: null },
    raid: null,
    lastUnknownMap: null,
    logStatus: { state: "idle" },
    screenshotStatus: { state: "idle" },
};

export function desktopReducer(state: DesktopState, action: DesktopAction): DesktopState {
    switch (action.type) {
        case "settingsLoaded":
        case "logsDirChanged":
            return { ...state, settings: action.settings };
        case "logStatus":
            return { ...state, logStatus: action.status };
        case "screenshotStatus":
            return { ...state, screenshotStatus: action.status };
        case "raidEvents": {
            // Only raid map events move the map; quest events are the tracker's.
            const raidEvents = action.events.filter((event): event is RaidMapLoaded => event.type === "raidMapLoaded");
            if (raidEvents.length === 0) {
                return state;
            }
            // The last event with a known map moves the app there. An unknown map at the end
            // of the batch is only reported; the app stays on the map it shows.
            const known = [...raidEvents].reverse().find((event) => event.mapKey !== null);
            const lastEvent = raidEvents[raidEvents.length - 1];
            return {
                ...state,
                raid: known ? { mapKey: known.mapKey as string, raw: known.raw, at: known.at } : state.raid,
                lastUnknownMap: lastEvent.mapKey === null ? lastEvent.raw : null,
            };
        }
    }
}
