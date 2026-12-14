export type MapRef = { key: string; name: string };
export type MapIndex = Map<string, MapRef>; // by map id

// Variants count as their base map (keys are normalized names).
const VARIANT_BASE = new Map(
    Object.entries({
        "night-factory": "factory",
        "infected-factory": "factory",
        "ground-zero-21": "ground-zero",
        "ground-zero-tutorial": "ground-zero",
        "the-lab-dark": "the-lab",
        "infected-lab": "the-lab",
    }),
);

export const baseMapKey = (key: string): string => VARIANT_BASE.get(key) ?? key;

const UNKNOWN_MAP: MapRef = { key: "unknown", name: "Unknown map" };

export function mapIndex(maps: { id: string; name: string; normalizedName: string }[]): MapIndex {
    const byKey = new Map(maps.map((map) => [map.normalizedName, map]));
    const index: MapIndex = new Map();
    for (const map of maps) {
        const base = byKey.get(baseMapKey(map.normalizedName)) ?? map;
        index.set(map.id, { key: base.normalizedName, name: base.name });
    }
    return index;
}

// The quest's own map plus its objectives' maps, A→Z, once each.
export function questMaps(
    quest: { map?: { id: string } | null; objectives: { maps?: { id: string }[] }[] },
    index: MapIndex,
): MapRef[] {
    const ids = new Set<string>();
    if (quest.map) {
        ids.add(quest.map.id);
    }
    for (const objective of quest.objectives) {
        for (const map of objective.maps ?? []) {
            ids.add(map.id);
        }
    }
    const byKey = new Map<string, MapRef>();
    for (const id of ids) {
        const ref = index.get(id) ?? UNKNOWN_MAP;
        byKey.set(ref.key, ref);
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}
