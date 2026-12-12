import { parseScreenshotName } from "./screenshot-name";
import type { ScreenshotFile, TrailPoint } from "./types";

// Screenshots taken since the raid started, oldest first. `raidAt` is a local time without a
// zone, which Date.parse reads as local time, like the file times. Png files without a
// position (taken in the menu) are only counted.
export function raidTrail(files: ScreenshotFile[], raidAt: string): { points: TrailPoint[]; withoutPosition: number } {
    const start = Date.parse(raidAt);
    const points: TrailPoint[] = [];
    let withoutPosition = 0;
    const thisRaid = files
        .filter((file) => file.modified >= start)
        .sort((a, b) => a.modified - b.modified || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const file of thisRaid) {
        const parsed = parseScreenshotName(file.name);
        if (parsed) {
            points.push({ file: file.name, at: file.modified, ...parsed });
        } else if (file.name.toLowerCase().endsWith(".png")) {
            withoutPosition += 1;
        }
    }
    return { points, withoutPosition };
}
