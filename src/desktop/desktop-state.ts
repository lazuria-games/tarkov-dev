import type { ScreenshotStatus } from "./position/types";
import type { GameEvent, LogStatus } from "./game-files/types";
import { DEFAULT_LOGS_DIR, type DesktopSettings } from "./persistence";

export type DesktopState = {
    settings: DesktopSettings;
    // The last raid on a known map. `endedAt` is null while it goes on; both times are local.
    raid: { mapKey: string; raw: string; at: string; endedAt: string | null } | null;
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

// The followers report their status on every poll, mostly the same one.
const sameStatus = (a: LogStatus, b: LogStatus) =>
    a.state === b.state && a.message === b.message && a.session === b.session;

const sameRaid = (a: DesktopState["raid"], b: DesktopState["raid"]) =>
    a === b || (a?.mapKey === b?.mapKey && a?.raw === b?.raw && a?.at === b?.at && a?.endedAt === b?.endedAt);

export function desktopReducer(state: DesktopState, action: DesktopAction): DesktopState {
    switch (action.type) {
        case "settingsLoaded":
        case "logsDirChanged":
            return { ...state, settings: action.settings };
        case "logStatus":
            return sameStatus(state.logStatus, action.status) ? state : { ...state, logStatus: action.status };
        case "screenshotStatus":
            return sameStatus(state.screenshotStatus, action.status)
                ? state
                : { ...state, screenshotStatus: action.status };
        case "raidEvents": {
            let { raid, lastUnknownMap } = state;
            for (const event of action.events) {
                if (event.type === "raidMapLoaded") {
                    if (event.mapKey === null) {
                        // Only reported; the app stays on the map it shows.
                        lastUnknownMap = event.raw;
                    } else {
                        raid = { mapKey: event.mapKey, raw: event.raw, at: event.at, endedAt: null };
                        lastUnknownMap = null;
                    }
                } else if (event.type === "raidEnded" && raid && raid.endedAt === null && lastUnknownMap === null) {
                    // On an unknown map `raid` is still the previous raid, which this end isn't about.
                    raid = { ...raid, endedAt: event.at };
                }
            }
            if (sameRaid(raid, state.raid) && lastUnknownMap === state.lastUnknownMap) {
                return state;
            }
            return { ...state, raid, lastUnknownMap };
        }
    }
}
