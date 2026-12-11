import { expect, test } from "@rstest/core";

import { readQuestHistory } from "./log-history";
import type { FollowerDeps } from "./log-follower";

const ROOT = "C:\\Logs";
const OLD = "log_2026.12.10_9-00-00_1.3.5.1.48982";
const NEW = "log_2026.12.11_14-00-00_1.3.5.1.48982";
const ACCEPTED = "5936d90786f7742b1420ba5b";
const TURNED_IN = "59674cd986f7744ab26e32f2";

const pushBlock = (date: string, type: number, templateId: string) =>
    `${date} 10:00:00.000|1.3.5.1.48982|Info|push-notifications|Got notification | ChatMessageReceived\n` +
    JSON.stringify({ type: "new_message", dialogId: "<masked>", message: { type, templateId } }, null, 2) +
    "\n";

function fakeDeps(entries: Record<string, string | string[]>): FollowerDeps {
    return {
        listDir: async (path) => {
            const value = entries[path];
            if (!Array.isArray(value)) {
                throw "not-found";
            }
            return value;
        },
        readAppended: async (path, offset) => {
            const value = entries[path];
            if (typeof value !== "string") {
                throw "not-found";
            }
            return { text: value.slice(offset), nextOffset: value.length };
        },
    };
}

test("reads every session oldest first", async () => {
    const pushName = (session: string) => `${session.slice(4)} push-notifications_000.log`;
    const deps = fakeDeps({
        [ROOT]: [NEW, OLD, "notes.txt"],
        [`${ROOT}\\${OLD}`]: [pushName(OLD)],
        [`${ROOT}\\${NEW}`]: [pushName(NEW), `${NEW.slice(4)} application_000.log`],
        [`${ROOT}\\${OLD}\\${pushName(OLD)}`]: pushBlock("2026-12-10", 10, `${ACCEPTED} description`),
        [`${ROOT}\\${NEW}\\${pushName(NEW)}`]: pushBlock("2026-12-11", 12, `${TURNED_IN} successMessageText`),
    });
    expect(await readQuestHistory(deps, ROOT)).toEqual([
        { type: "questAccepted", taskId: ACCEPTED, at: new Date("2026-12-10T10:00:00.000").getTime() },
        { type: "questTurnedIn", taskId: TURNED_IN, at: new Date("2026-12-11T10:00:00.000").getTime() },
    ]);
});

test("missing folder gives no history", async () => {
    expect(await readQuestHistory(fakeDeps({}), ROOT)).toEqual([]);
});
