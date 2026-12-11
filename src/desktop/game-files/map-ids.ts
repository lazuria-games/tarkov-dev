// Game map names, as written in the application log, mapped to the fork's map keys
// (the keys in src/data/maps.json). Two kinds of names appear:
// - scene preset bundles: "scene preset path:maps/<bundle>.bundle"
// - location ids: "Location: <id>," in TRACE-NetworkGameCreate lines
//
// Names marked "unconfirmed" are the game's known location ids but had not been seen in
// this player's logs when the table was written (2026-12-11). Scene preset bundles for
// Labs, Ground Zero and Labyrinth are still unknown, so those maps resolve to null.
const MAP_KEYS: Record<string, string> = {
    // Scene preset bundles
    customs_preset: "customs",
    factory_day_preset: "factory",
    factory_night_preset: "factory",
    shopping_mall: "interchange",
    rezerv_base_preset: "reserve",
    city_preset: "streets-of-tarkov",
    shoreline_preset: "shoreline",
    lighthouse_preset: "lighthouse",
    woods_preset: "woods",

    // Location ids
    bigmap: "customs",
    factory4_day: "factory", // unconfirmed
    factory4_night: "factory",
    Interchange: "interchange",
    RezervBase: "reserve",
    TarkovStreets: "streets-of-tarkov",
    Shoreline: "shoreline",
    Lighthouse: "lighthouse", // unconfirmed
    Woods: "woods", // unconfirmed
    laboratory: "the-lab", // unconfirmed
    Sandbox: "ground-zero", // unconfirmed
    Sandbox_high: "ground-zero", // unconfirmed
    Labyrinth: "the-labyrinth", // unconfirmed
};

export function mapKeyFor(raw: string): string | null {
    return Object.prototype.hasOwnProperty.call(MAP_KEYS, raw) ? MAP_KEYS[raw] : null;
}
