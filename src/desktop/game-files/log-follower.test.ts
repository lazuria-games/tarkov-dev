import { expect, test } from "@rstest/core";

import { type FollowerDeps, LogFollower } from "./log-follower";
import type { GameEvent, LogStatus } from "./types";

const ROOT = "C:\\Logs";
const OLD = "log_2026.12.11_9-48-39_1.3.5.1.48982";
const NEW = "log_2026.12.11_14-20-44_1.3.5.1.48982";
const NEWER = "log_2026.12.12_8-00-00_1.3.5.1.48982";

const line = (time: string, bundle: string) =>
    `2026-12-11 ${time}|1.3.5.1.48982|Info|application|scene preset path:maps/${bundle}.bundle rcid=<x>\n`;

// In-memory folders and files keyed by full path, mimicking the Tauri commands.
function fakeFiles(initial: Record<string, string | string[]>) {
    const entries = new Map(Object.entries(initial));
    const deps: FollowerDeps = {
        listDir: async (path) => {
            const value = entries.get(path);
            if (!Array.isArray(value)) {
                throw "not-found";
            }
            return value;
        },
        readAppended: async (path, offset) => {
            const value = entries.get(path);
            if (typeof value !== "string") {
                throw "not-found";
            }
            const start = value.length < offset ? 0 : offset;
            return { text: value.slice(start), nextOffset: value.length };
        },
    };
    return { entries, deps };
}

function follow(deps: FollowerDeps) {
    const batches: GameEvent[][] = [];
    const statuses: LogStatus[] = [];
    const follower = new LogFollower(
        deps,
        ROOT,
        (events) => batches.push(events),
        (status) => statuses.push(status),
    );
    return { follower, batches, statuses };
}

const last = <T>(items: T[]): T | undefined => items[items.length - 1];

const mapKeys = (events: GameEvent[]) =>
    events.flatMap((event) => (event.type === "raidMapLoaded" ? [event.mapKey] : []));

const appLog = (session: string) => `${ROOT}\\${session}\\${session.slice(4)} application_000.log`;

function twoSessions() {
    return fakeFiles({
        [ROOT]: [OLD, NEW],
        [`${ROOT}\\${OLD}`]: [`${OLD.slice(4)} application_000.log`],
        [`${ROOT}\\${NEW}`]: [`${NEW.slice(4)} application_000.log`, `${NEW.slice(4)} backend_000.log`],
        [appLog(OLD)]: line("10:00:00.000", "woods_preset"),
        [appLog(NEW)]: line("14:30:00.000", "shopping_mall") + line("15:00:00.000", "city_preset"),
    });
}

test("reads the newest session from the start", async () => {
    const { deps } = twoSessions();
    const { follower, batches, statuses } = follow(deps);
    await follower.poll();
    expect(batches).toHaveLength(1);
    expect(mapKeys(batches[0])).toEqual(["interchange", "streets-of-tarkov"]);
    expect(last(statuses)).toEqual({ state: "watching", session: NEW });
});

test("only new text on next poll", async () => {
    const { entries, deps } = twoSessions();
    const { follower, batches } = follow(deps);
    await follower.poll();
    entries.set(appLog(NEW), `${entries.get(appLog(NEW))}${line("16:00:00.000", "rezerv_base_preset")}`);
    await follower.poll();
    expect(batches).toHaveLength(2);
    expect(mapKeys(batches[1])).toEqual(["reserve"]);
});

test("switches to a newer session", async () => {
    const { entries, deps } = twoSessions();
    const { follower, batches, statuses } = follow(deps);
    await follower.poll();
    // The new session's file is longer than the old offset would allow skipping.
    entries.set(ROOT, [OLD, NEW, NEWER]);
    entries.set(`${ROOT}\\${NEWER}`, [`${NEWER.slice(4)} application_000.log`]);
    entries.set(appLog(NEWER), line("08:01:00.000", "customs_preset").repeat(3));
    await follower.poll();
    expect(mapKeys(batches[1])).toEqual(["customs", "customs", "customs"]);
    expect(last(statuses)).toEqual({ state: "watching", session: NEWER });
});

test("reports missing folder", async () => {
    const { deps } = fakeFiles({});
    const { follower, batches, statuses } = follow(deps);
    await follower.poll();
    expect(last(statuses)).toEqual({ state: "missing-folder" });
    expect(batches).toHaveLength(0);
});

test("reports other errors", async () => {
    const { deps } = fakeFiles({});
    deps.listDir = async () => {
        throw "outside-roots";
    };
    const { follower, statuses } = follow(deps);
    await follower.poll();
    expect(last(statuses)).toEqual({ state: "error", message: "outside-roots" });
});

test("no application log yet", async () => {
    const { deps } = fakeFiles({ [ROOT]: [NEW], [`${ROOT}\\${NEW}`]: [] });
    const { follower, batches, statuses } = follow(deps);
    await expect(follower.poll()).resolves.toBeUndefined();
    expect(batches).toHaveLength(0);
    expect(last(statuses)).toEqual({ state: "watching", session: NEW });
});

test("no sessions yet", async () => {
    const { deps } = fakeFiles({ [ROOT]: [] });
    const { follower, batches, statuses } = follow(deps);
    await follower.poll();
    expect(batches).toHaveLength(0);
    expect(last(statuses)).toEqual({ state: "watching" });
});

const TASK = "5936d90786f7742b1420ba5b";
const pushLog = (session: string) => `${ROOT}\\${session}\\${session.slice(4)} push-notifications_000.log`;
const pushBlock = (time: string, type: number, key: string) =>
    `2026-12-11 ${time}|1.3.5.1.48982|Info|push-notifications|Got notification | ChatMessageReceived\n` +
    JSON.stringify(
        { type: "new_message", dialogId: "<masked>", message: { type, templateId: `${TASK} ${key}` } },
        null,
        2,
    ) +
    "\n";

function sessionWithPush(push: string) {
    return fakeFiles({
        [ROOT]: [NEW],
        [`${ROOT}\\${NEW}`]: [`${NEW.slice(4)} application_000.log`, `${NEW.slice(4)} push-notifications_000.log`],
        [appLog(NEW)]: "",
        [pushLog(NEW)]: push,
    });
}

test("emits quest events", async () => {
    const { deps } = sessionWithPush(pushBlock("14:30:00.000", 10, "description"));
    const { follower, batches } = follow(deps);
    await follower.poll();
    expect(batches).toEqual([
        [{ type: "questAccepted", taskId: TASK, at: new Date("2026-12-11T14:30:00.000").getTime() }],
    ]);
});

test("re-reads an unfinished push block", async () => {
    const full = pushBlock("14:30:00.000", 12, "successMessageText");
    const { entries, deps } = sessionWithPush(full.slice(0, full.length - 30));
    const { follower, batches } = follow(deps);
    await follower.poll();
    expect(batches).toHaveLength(0);
    entries.set(pushLog(NEW), full);
    await follower.poll();
    await follower.poll();
    expect(batches).toEqual([
        [{ type: "questTurnedIn", taskId: TASK, at: new Date("2026-12-11T14:30:00.000").getTime() }],
    ]);
});

test("a failing push read doesn't lose the raid events", async () => {
    const { entries, deps } = sessionWithPush(pushBlock("14:31:00.000", 10, "description"));
    entries.set(appLog(NEW), line("14:30:00.000", "city_preset"));
    const { readAppended } = deps;
    let failed = false;
    deps.readAppended = async (path, offset) => {
        if (path === pushLog(NEW) && !failed) {
            failed = true;
            throw "sharing-violation";
        }
        return readAppended(path, offset);
    };
    const { follower, batches, statuses } = follow(deps);
    await follower.poll();
    expect(batches.map(mapKeys)).toEqual([["streets-of-tarkov"]]);
    expect(last(statuses)).toEqual({ state: "error", session: NEW, message: "sharing-violation" });
    await follower.poll();
    expect(batches).toHaveLength(2);
    expect(batches[1]).toEqual([
        { type: "questAccepted", taskId: TASK, at: new Date("2026-12-11T14:31:00.000").getTime() },
    ]);
    expect(last(statuses)).toEqual({ state: "watching", session: NEW });
});
