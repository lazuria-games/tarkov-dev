import { mapKeyFor } from "./map-ids";
import type { RaidEnded, RaidMapLoaded } from "./types";

// "2026-12-03 00:22:23.558|1.3.5.1.48982|Info|application|<message>"
const LINE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})\|[^|]*\|[^|]*\|[^|]*\|(.*)$/;
const SCENE_PRESET = /^scene preset path:maps\/([A-Za-z0-9_]+)\.bundle/;
const NETWORK_GAME = /^TRACE-NetworkGameCreate .*\bLocation: ([A-Za-z0-9_]+),/;
// Written when a raid ends, and again now and then in the menu.
const PROFILE_SELECTED = /^PrepareSelectedProfileLocally ProfileId:/;

// Turns application log text into raid events, in file order.
export function parseApplicationLog(text: string): (RaidMapLoaded | RaidEnded)[] {
    const events: (RaidMapLoaded | RaidEnded)[] = [];
    for (const line of text.split(/\r?\n/)) {
        const match = LINE.exec(line);
        if (!match) {
            continue;
        }
        const [, date, time, message] = match;
        const at = `${date}T${time}`;
        if (PROFILE_SELECTED.test(message)) {
            events.push({ type: "raidEnded", at });
            continue;
        }
        const raw = SCENE_PRESET.exec(message)?.[1] ?? NETWORK_GAME.exec(message)?.[1];
        if (!raw) {
            continue;
        }
        events.push({ type: "raidMapLoaded", raw, mapKey: mapKeyFor(raw), at });
    }
    return events;
}
