// The map page keeps its settings in localStorage under this key. At every start the app sets what its
// panel relies on: the layer control is always expanded and the Task Filter's leftovers are cleared
// (the panel's eyes replace it). "Only active tasks" is turned on once, so the map shows only the
// tracker's pins; the player's other map settings are kept, and so is a later choice to turn it off.
const KEY = "savedMapSettings";
// Set after the one-time switch.
const SEEDED_KEY = "desktopOnlyActiveSeeded";

// The map page's own defaults (src/pages/map/index.jsx), with only-active turned on and the layer control expanded.
const APP_DEFAULTS = {
    style: "svg",
    hiddenGroups: [],
    hiddenLayers: [],
    collapsedGroups: [],
    showOnlyActiveTasks: true,
    expandMapLegend: true,
    expandSearch: false,
    alwaysShowSnipers: true,
    alwaysShowExtracts: false,
    alwaysShowHazardBounds: false,
    hiddenTasks: [],
};

const readSettings = (storage: Storage): Record<string, unknown> | null => {
    try {
        const value: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
        return value !== null && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
};

export function seedMapSettings(storage: Storage): void {
    const existing = readSettings(storage);
    const first = storage.getItem(SEEDED_KEY) === null;
    const next = existing
        ? { ...existing, expandMapLegend: true, hiddenTasks: [], ...(first ? { showOnlyActiveTasks: true } : {}) }
        : APP_DEFAULTS;
    storage.setItem(KEY, JSON.stringify(next));
    storage.setItem(SEEDED_KEY, "1");
}
