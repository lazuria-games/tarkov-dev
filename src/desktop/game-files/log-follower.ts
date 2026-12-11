import { parseApplicationLog } from "./application-log";
import { applicationLogFile, newestSession } from "./log-sessions";
import type { listDir, readAppended } from "./tauri-bridge";
import type { LogStatus, RaidMapLoaded } from "./types";

export type FollowerDeps = { listDir: typeof listDir; readAppended: typeof readAppended };

const join = (folder: string, name: string) => `${folder.replace(/[\\/]+$/, "")}\\${name}`;

// Follows the application log of the game's newest session folder: each poll reads only
// the lines added since the previous one and reports the raid map events in them.
export class LogFollower {
    private session: string | null = null;
    private offset = 0;
    private timer: ReturnType<typeof setInterval> | null = null;
    private polling = false;

    constructor(
        private readonly deps: FollowerDeps,
        private readonly logsDir: string,
        private readonly onEvents: (events: RaidMapLoaded[]) => void,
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
        }

        try {
            const sessionDir = join(this.logsDir, session);
            const file = applicationLogFile(await this.deps.listDir(sessionDir));
            if (file) {
                const { text, nextOffset } = await this.deps.readAppended(join(sessionDir, file), this.offset);
                this.offset = nextOffset;
                const events = parseApplicationLog(text);
                if (events.length > 0) {
                    this.onEvents(events);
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
