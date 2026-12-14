import type L from "leaflet";

import rawMaps from "../../data/maps.json";
import type { OwnPin } from "./types";

type RawMap = {
    key: string;
    projection: string;
    altMaps?: string[];
    layers?: { name: string; extents?: unknown }[];
};

const floorsByKey = new Map<string, string[]>(
    (rawMaps as { maps: RawMap[] }[])
        .flatMap((group) => group.maps)
        .filter((map) => map.projection === "interactive")
        .flatMap((map) => {
            const floors = (map.layers ?? []).filter((layer) => layer.extents).map((layer) => layer.name);
            return [map.key, ...(map.altMaps ?? [])].map((key): [string, string[]] => [key, floors]);
        }),
);

const NO_FLOORS: string[] = [];

// The floors a map has besides its main one, in the layer list's order.
export const floorsOf = (mapKey: string): string[] => floorsByKey.get(mapKey) ?? NO_FLOORS;

// A floor that the map no longer has counts as the main one, so that its pins can't be lost.
export const floorOf = (pin: Pick<OwnPin, "floor">, floors: string[]): string | null =>
    pin.floor !== null && floors.includes(pin.floor) ? pin.floor : null;

export const floorLabel = (floor: string | null): string => floor ?? "Ground";

// The page draws each floor as a layer over the main one, and shows one at a time.
export const isFloorLayer = (layer: L.Layer): boolean =>
    layer.options.layerType === "level" && layer.options.overlay === true;

const floorLayers = (map: L.Map): L.Layer[] =>
    map.layerControl._layers.map(({ layer }) => layer).filter((layer) => isFloorLayer(layer));

export function shownFloor(map: L.Map): string | null {
    const shown = floorLayers(map).find((layer) => map.hasLayer(layer));
    return shown ? String(shown.options.name) : null;
}

export function showFloor(map: L.Map, floor: string | null): void {
    const layers = floorLayers(map);
    for (const layer of layers) {
        if (layer.options.name !== floor && map.hasLayer(layer)) {
            map.removeLayer(layer);
        }
    }
    const wanted = layers.find((layer) => layer.options.name === floor);
    if (wanted && !map.hasLayer(wanted)) {
        map.addLayer(wanted);
    }
}
