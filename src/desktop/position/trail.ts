import { parseScreenshotName } from "./screenshot-name";
import type { ScreenshotFile, TrailPoint } from "./types";

// Screenshots taken during the raid, oldest first; `endedAt` is null while it goes on. Both are
// local times without a zone, which Date.parse reads as local time, like the file times. Png
// files without a position are only counted.
export function raidTrail(
    files: ScreenshotFile[],
    raidAt: string,
    endedAt: string | null,
): { points: TrailPoint[]; withoutPosition: number } {
    const start = Date.parse(raidAt);
    const end = endedAt === null ? Infinity : Date.parse(endedAt);
    const points: TrailPoint[] = [];
    let withoutPosition = 0;
    const thisRaid = files
        .filter((file) => file.modified >= start && file.modified <= end)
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
