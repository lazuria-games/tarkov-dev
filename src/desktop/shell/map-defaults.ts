// The map page keeps its settings in localStorage under this key. On the app's first run the
// "only active tasks" view is turned on, so the map shows only the tracker's pins. A value the
// player already has is left alone.
const KEY = "savedMapSettings";

// The map page's own defaults (src/pages/map/index.jsx), with only-active turned on.
const APP_DEFAULTS = {
    style: "svg",
    hiddenGroups: [],
    hiddenLayers: [],
    collapsedGroups: [],
    showOnlyActiveTasks: true,
    expandMapLegend: false,
    expandSearch: false,
    alwaysShowSnipers: true,
    alwaysShowExtracts: false,
    alwaysShowHazardBounds: false,
    hiddenTasks: [],
};

export function seedMapSettings(storage: Storage): void {
    if (storage.getItem(KEY) === null) {
        storage.setItem(KEY, JSON.stringify(APP_DEFAULTS));
    }
}
