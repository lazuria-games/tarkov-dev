import type { DesktopState } from "../desktop-state";

type Props = {
    state: DesktopState;
    mapName: (mapKey: string) => string;
};

const timeOf = (at: string) => at.slice(11, 16);

export function statusText({ logStatus, raid, lastUnknownMap }: DesktopState, mapName: (key: string) => string) {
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
    return parts.join(" · ");
}

export default function StatusStrip({ state, mapName }: Props) {
    const problem = state.logStatus.state === "missing-folder" || state.logStatus.state === "error";
    return (
        <div className={`desktop-status${problem ? " desktop-status-problem" : ""}`} role="status">
            {statusText(state, mapName)}
        </div>
    );
}
