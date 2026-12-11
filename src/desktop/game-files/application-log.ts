import { mapKeyFor } from "./map-ids";
import type { RaidMapLoaded } from "./types";

// "2026-12-03 00:22:23.558|1.3.5.1.48982|Info|application|<message>"
const LINE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})\|[^|]*\|[^|]*\|[^|]*\|(.*)$/;
const SCENE_PRESET = /^scene preset path:maps\/([A-Za-z0-9_]+)\.bundle/;
const NETWORK_GAME = /^TRACE-NetworkGameCreate .*\bLocation: ([A-Za-z0-9_]+),/;

// Turns application log text into raid map events, in file order.
export function parseApplicationLog(text: string): RaidMapLoaded[] {
    const events: RaidMapLoaded[] = [];
    for (const line of text.split(/\r?\n/)) {
        const match = LINE.exec(line);
        if (!match) {
            continue;
        }
        const [, date, time, message] = match;
        const raw = SCENE_PRESET.exec(message)?.[1] ?? NETWORK_GAME.exec(message)?.[1];
        if (!raw) {
            continue;
        }
        events.push({ type: "raidMapLoaded", raw, mapKey: mapKeyFor(raw), at: `${date}T${time}` });
    }
    return events;
}
