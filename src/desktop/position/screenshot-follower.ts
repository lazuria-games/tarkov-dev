import type { ScreenshotFile, ScreenshotStatus } from "./types";

export type ListFiles = (path: string) => Promise<ScreenshotFile[]>;

const sameFiles = (left: ScreenshotFile[], right: ScreenshotFile[]) =>
    left.length === right.length &&
    left.every((file, index) => file.name === right[index].name && file.modified === right[index].modified);

// Polls the screenshots folder and reports its files whenever the list changes.
export class ScreenshotFollower {
    private last: ScreenshotFile[] | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    private polling = false;
    // Bumped by stop(): a poll that started in an earlier run must report nothing.
    private run = 0;

    constructor(
        private readonly listFiles: ListFiles,
        private readonly dir: string,
        private readonly onFiles: (files: ScreenshotFile[]) => void,
        private readonly onStatus: (status: ScreenshotStatus) => void,
    ) {}

    async poll(): Promise<void> {
        const run = this.run;
        let files: ScreenshotFile[];
        try {
            files = await this.listFiles(this.dir);
        } catch (error) {
            if (run !== this.run) {
                return;
            }
            // Report the files again once the folder is readable again.
            this.last = null;
            this.onStatus(
                error === "not-found" ? { state: "missing-folder" } : { state: "error", message: String(error) },
            );
            return;
        }
        if (run !== this.run) {
            return;
        }
        // The first successful poll always reports, even an empty list.
        if (this.last === null || !sameFiles(this.last, files)) {
            this.last = files;
            this.onFiles(files);
        }
        this.onStatus({ state: "watching" });
    }

    start(intervalMs = 2000): void {
        this.stop();
        const run = this.run;
        const tick = async () => {
            // Never let two polls overlap.
            if (this.polling) {
                return;
            }
            this.polling = true;
            try {
                await this.poll();
            } finally {
                // A poll from an earlier run must not clear the flag of the current one.
                if (run === this.run) {
                    this.polling = false;
                }
            }
        };
        void tick();
        this.timer = setInterval(tick, intervalMs);
    }

    stop(): void {
        this.run += 1;
        this.polling = false;
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}
