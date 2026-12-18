import { parseApplicationLog } from "./application-log";
import { applicationLogFile, newestSession, pushLogFiles } from "./log-sessions";
import { parsePushNotifications } from "./push-notifications";
import type { listDir, readAppended } from "./tauri-bridge";
import type { GameEvent, LogStatus } from "./types";

export type FollowerDeps = { listDir: typeof listDir; readAppended: typeof readAppended };

export const joinPath = (folder: string, name: string) => `${folder.replace(/[\\/]+$/, "")}\\${name}`;

// Byte length of text as UTF-8, which is how read offsets are counted.
export const utf8Length = (text: string) => new TextEncoder().encode(text).length;

// Follows the application and push-notifications logs of the game's newest session folder:
// each poll reads only what was added since the previous one and reports the events in it.
export class LogFollower {
    private session: string | null = null;
    private offset = 0;
    private pushFile: string | null = null;
    private pushOffset = 0;
    private timer: ReturnType<typeof setInterval> | null = null;
    private polling = false;

    constructor(
        private readonly deps: FollowerDeps,
        private readonly logsDir: string,
        private readonly onEvents: (events: GameEvent[]) => void,
        private readonly onStatus: (status: LogStatus) => void,
    ) {}

    async poll(): Promise<void> {
        let sessions: string[];
        try {
            sessions = await this.deps.listDir(this.logsDir);
        } catch (error) {
            this.onStatus(
                error === "not-found" ? { state: "missing-folder" } : { state: "error", message: String(error) },
            );
            return;
        }

        const session = newestSession(sessions);
        if (!session) {
            this.onStatus({ state: "watching" });
            return;
        }
        if (session !== this.session) {
            this.session = session;
            this.offset = 0;
            this.pushFile = null;
            this.pushOffset = 0;
        }

        try {
            const sessionDir = joinPath(this.logsDir, session);
            const files = await this.deps.listDir(sessionDir);
            const file = applicationLogFile(files);
            if (file) {
                const { text, nextOffset } = await this.deps.readAppended(joinPath(sessionDir, file), this.offset);
                this.offset = nextOffset;
                // Reported before the push file is touched: if reading that one fails, these are not read again.
                const raidEvents = parseApplicationLog(text);
                if (raidEvents.length > 0) {
                    this.onEvents(raidEvents);
                }
            }
            const pushFiles = pushLogFiles(files);
            const pushFile = pushFiles.length > 0 ? pushFiles[pushFiles.length - 1] : null;
            if (pushFile) {
                if (pushFile !== this.pushFile) {
                    this.pushFile = pushFile;
                    this.pushOffset = 0;
                }
                const { text, nextOffset } = await this.deps.readAppended(
                    joinPath(sessionDir, pushFile),
                    this.pushOffset,
                );
                const { events: questEvents, rest } = parsePushNotifications(text);
                // An unfinished notification at the end is read again on the next poll.
                this.pushOffset = nextOffset - utf8Length(rest);
                if (questEvents.length > 0) {
                    this.onEvents(questEvents);
                }
            }
            this.onStatus({ state: "watching", session });
        } catch (error) {
            this.onStatus({ state: "error", session, message: String(error) });
        }
    }

    start(intervalMs = 2000): void {
        this.stop();
        const tick = async () => {
            // Never let two polls overlap: a slow read would otherwise be read twice.
            if (this.polling) {
                return;
            }
            this.polling = true;
            try {
                await this.poll();
            } finally {
                this.polling = false;
            }
        };
        void tick();
        this.timer = setInterval(tick, intervalMs);
    }

    stop(): void {
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}
