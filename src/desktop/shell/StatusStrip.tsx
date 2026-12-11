import type { DesktopState } from "../desktop-state";

export type QuestCounts = { accepted: number; unknownEvents: number };

type Props = {
    state: DesktopState;
    mapName: (mapKey: string) => string;
    quests?: QuestCounts;
};

const timeOf = (at: string) => at.slice(11, 16);

export function statusText(
    { logStatus, raid, lastUnknownMap }: DesktopState,
    mapName: (key: string) => string,
    quests?: QuestCounts,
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

export default function StatusStrip({ state, mapName, quests }: Props) {
    const problem = state.logStatus.state === "missing-folder" || state.logStatus.state === "error";
    return (
        <div className={`desktop-status${problem ? " desktop-status-problem" : ""}`} role="status">
            {statusText(state, mapName, quests)}
        </div>
    );
}
