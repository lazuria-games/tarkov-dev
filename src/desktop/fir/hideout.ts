import type { BuiltLevels, FirStation } from "./types";

export const STASH_ID = "5d484fc0654e76006657e0ab";

// The stored level, capped at the station's level count; an unknown station is 0.
export function builtLevel(stations: FirStation[], built: BuiltLevels, stationId: string): number {
    const station = stations.find((s) => s.id === stationId);
    if (!station) return 0;
    return Math.min(built[stationId] ?? 0, station.levels.length);
}

// Sets a station to the level the player picked. Raising builds everything the levels up to
// it require, cascading; lowering only changes that station (0 removes it). The Stash is
// built when something requires it but never pulls its own prerequisites: the Edge of
// Darkness edition starts with it at level 4. Never changes the `built` it receives.
export function setBuiltLevel(
    stations: FirStation[],
    built: BuiltLevels,
    stationId: string,
    level: number,
): { built: BuiltLevels; alsoBuilt: { stationId: string; level: number }[] } {
    const next: BuiltLevels = { ...built };
    if (level <= builtLevel(stations, built, stationId)) {
        if (level > 0) next[stationId] = level;
        else delete next[stationId];
        return { built: next, alsoBuilt: [] };
    }

    const stack = [{ stationId, level }];
    while (stack.length) {
        const target = stack.pop()!;
        if (builtLevel(stations, next, target.stationId) >= target.level) continue;
        next[target.stationId] = target.level;
        if (target.stationId === STASH_ID) continue;
        const station = stations.find((s) => s.id === target.stationId);
        for (const stationLevel of station?.levels ?? []) {
            if (stationLevel.level > target.level) continue;
            for (const req of stationLevel.stationLevelRequirements) {
                stack.push({ stationId: req.station.id, level: req.level });
            }
        }
    }

    const alsoBuilt = Object.entries(next)
        .filter(([id, lv]) => id !== stationId && lv > (built[id] ?? 0))
        .map(([id, lv]) => ({ stationId: id, level: lv }));
    return { built: next, alsoBuilt };
}
