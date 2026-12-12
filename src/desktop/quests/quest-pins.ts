import rawMaps from "../../data/maps.json";
import { mapIndex, type MapRef } from "./quest-maps";

export type Position = { x: number; y: number; z: number };
export type PinObjective = {
    id: string;
    questItem?: { id: string; name: string; baseImageLink?: string } | null;
    zones?: {
        id: string;
        map: { id: string };
        position: Position;
        outline?: Position[];
        top?: number;
        bottom?: number;
    }[];
    possibleLocations?: { map: { id: string }; positions: Position[] }[];
};
export type Pin = {
    kind: "item" | "zone";
    mapId: string;
    position: Position;
    outline?: Position[];
    top?: number;
    bottom?: number;
};

// Items first, then zones; every map unless mapId is given.
export function objectivePins(objective: PinObjective, mapId?: string): Pin[] {
    const pins: Pin[] = [];
    // The API lists some zones twice; a second pin at the same point would be invisible.
    const add = (pin: Pin) => {
        const { x, y, z } = pin.position;
        const isSame = ({ kind, mapId, position: p }: Pin) =>
            kind === pin.kind && mapId === pin.mapId && p.x === x && p.y === y && p.z === z;
        if (!pins.some(isSame)) {
            pins.push(pin);
        }
    };
    for (const location of objective.possibleLocations ?? []) {
        if (mapId === undefined || location.map.id === mapId) {
            for (const position of location.positions) {
                add({ kind: "item", mapId: location.map.id, position });
            }
        }
    }
    for (const zone of objective.zones ?? []) {
        if (mapId === undefined || zone.map.id === mapId) {
            add({
                kind: "zone",
                mapId: zone.map.id,
                position: zone.position,
                outline: zone.outline,
                top: zone.top,
                bottom: zone.bottom,
            });
        }
    }
    return pins;
}

// The keys the map page can draw: the interactive maps and their alternates.
const drawnKeys = new Set<string>(
    (rawMaps as { maps: { key: string; projection: string; altMaps?: string[] }[] }[])
        .flatMap((group) => group.maps)
        .filter((map) => map.projection === "interactive")
        .flatMap((map) => [map.key, ...(map.altMaps ?? [])]),
);

export type PinMaps = Map<string, { base: MapRef; key: string }>; // by map id; only maps the app can draw

export function pinMaps(maps: { id: string; name: string; normalizedName: string }[]): PinMaps {
    const bases = mapIndex(maps);
    const result: PinMaps = new Map();
    for (const map of maps) {
        const base = bases.get(map.id);
        if (base && drawnKeys.has(map.normalizedName)) {
            result.set(map.id, { base, key: map.normalizedName });
        }
    }
    return result;
}

export type PinTarget = { key: string; name: string; mapKeys: string[] }; // key and name of the base map

export function pinTargets(objective: PinObjective, maps: PinMaps): PinTarget[] {
    const targets = new Map<string, { name: string; keys: Set<string> }>();
    for (const pin of objectivePins(objective)) {
        const map = maps.get(pin.mapId);
        if (map) {
            const target = targets.get(map.base.key) ?? { name: map.base.name, keys: new Set() };
            target.keys.add(map.key);
            targets.set(map.base.key, target);
        }
    }
    return [...targets.entries()]
        .map(([key, { name, keys }]) => ({
            key,
            name,
            mapKeys: [...keys].sort((a, b) => Number(b === key) - Number(a === key) || a.localeCompare(b)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export const targetMapKey = (mapKeys: string[], lastMap: string): string =>
    mapKeys.includes(lastMap) ? lastMap : mapKeys[0];
