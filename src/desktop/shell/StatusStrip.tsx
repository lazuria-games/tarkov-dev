import type { DesktopState } from "../desktop-state";
import type { ScreenshotInfo } from "../position/use-player-position";

export type QuestCounts = { accepted: number; unknownEvents: number };

type Props = {
    state: DesktopState;
    mapName: (mapKey: string) => string;
    quests?: QuestCounts;
    screenshots?: ScreenshotInfo;
};

const timeOf = (at: string) => at.slice(11, 16);

// Local HH:mm of an epoch time, like the log's times.
const clockOf = (epochMs: number) => {
    const date = new Date(epochMs);
    return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
};

export function statusText(
    { logStatus, screenshotStatus, raid, lastUnknownMap }: DesktopState,
    mapName: (key: string) => string,
    quests?: QuestCounts,
    screenshots?: ScreenshotInfo,
) {
    const parts: string[] = [];
    switch (logStatus.state) {
        case "idle":
            parts.push("Logs: starting");
            break;
        case "missing-folder":
            parts.push("Logs: folder not found — set it in Settings");
            break;
        case "error":
            parts.push(`Logs: error — ${logStatus.message ?? "unknown"}`);
            break;
        case "watching":
            parts.push("Logs: watching");
            break;
    }
    if (raid) {
        parts.push(`Raid: ${mapName(raid.mapKey)} (${raid.raw}) · ${timeOf(raid.at)}`);
    }
    if (lastUnknownMap) {
        parts.push(`Unknown map: ${lastUnknownMap}`);
    }
    switch (screenshotStatus.state) {
        case "idle":
            break;
        case "missing-folder":
            parts.push("Screenshots: folder not found yet");
            break;
        case "error":
            parts.push(`Screenshots: error — ${screenshotStatus.message ?? "unknown"}`);
            break;
        case "watching":
            if (screenshots && screenshots.last !== null) {
                parts.push(`Last screenshot ${clockOf(screenshots.last)}`);
            }
            if (screenshots && screenshots.withoutPosition > 0) {
                parts.push(
                    screenshots.withoutPosition === 1
                        ? "1 screenshot without a position"
                        : `${screenshots.withoutPosition} screenshots without a position`,
                );
            }
            break;
    }
    if (quests) {
        parts.push(`Quests: ${quests.accepted} accepted`);
        if (quests.unknownEvents > 0) {
            parts.push(
                quests.unknownEvents === 1
                    ? "1 log event for an unknown quest"
                    : `${quests.unknownEvents} log events for unknown quests`,
            );
        }
    }
    return parts.join(" · ");
}

export default function StatusStrip({ state, mapName, quests, screenshots }: Props) {
    // A missing screenshots folder is normal: the game creates it with the first screenshot.
    const problem =
        state.logStatus.state === "missing-folder" ||
        state.logStatus.state === "error" ||
        state.screenshotStatus.state === "error";
    const text = statusText(state, mapName, quests, screenshots);
    return (
        // The strip is cut off when the window is narrow; the tooltip has the whole text.
        <div className={`desktop-status${problem ? " desktop-status-problem" : ""}`} role="status" title={text}>
            {text}
        </div>
    );
}
