import { parsePushNotifications } from "./push-notifications";
import { joinPath, type FollowerDeps } from "./log-follower";
import { pushLogFiles, sessionTime } from "./log-sessions";
import type { QuestEvent } from "./types";

// Reads the quest events of every session folder, oldest first, so the tracker can rebuild
// its history. A missing logs folder gives no history; a folder that fails to list is skipped.
export async function readQuestHistory(deps: FollowerDeps, logsDir: string): Promise<QuestEvent[]> {
    let names: string[];
    try {
        names = await deps.listDir(logsDir);
    } catch {
        return [];
    }
    const sessions = names
        .map((name) => ({ name, time: sessionTime(name) }))
        .filter((session): session is { name: string; time: number } => session.time !== null)
        .sort((a, b) => a.time - b.time);

    const events: QuestEvent[] = [];
    for (const session of sessions) {
        const sessionDir = joinPath(logsDir, session.name);
        let files: string[];
        try {
            files = await deps.listDir(sessionDir);
        } catch {
            continue;
        }
        for (const file of pushLogFiles(files)) {
            events.push(...(await readWholeFile(deps, joinPath(sessionDir, file))));
        }
    }
    return events;
}

async function readWholeFile(deps: FollowerDeps, path: string): Promise<QuestEvent[]> {
    let text = "";
    let offset = 0;
    // A file can be larger than one read returns; keep reading while the offset moves.
    for (;;) {
        const chunk = await deps.readAppended(path, offset);
        text += chunk.text;
        if (chunk.nextOffset <= offset) {
            break;
        }
        offset = chunk.nextOffset;
    }
    return parsePushNotifications(text).events;
}
