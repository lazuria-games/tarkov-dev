import type L from "leaflet";

import type { PhotoPlace, PinKind } from "../notebook/types";
import { baseMapKey } from "../quests/quest-maps";
import type { Position } from "../quests/quest-pins";
import { popupObjective } from "./pin-popup";

export type PinPlace = { place: PhotoPlace; name: string };

const NAME_LENGTH = 80;

// The page's layer keys that are a kind of pin by themselves.
const KINDS: Record<string, PinKind> = {
    "extract_pmc": "extract_pmc",
    "extract_scav": "extract_scav",
    "extract_shared": "extract_shared",
    "extract_transit": "transit",
    "stationarygun": "stationarygun",
    "btr-stop": "btr-stop",
    "switch": "switch",
    "lock": "lock",
};

// And those with one layer per type of the same kind.
const TYPED_KIND = /^(spawn|container|hazard)_/;

function pinKind(marker: L.Marker, layerKey: string | undefined): PinKind | undefined {
    // Loose loot is in a layer per category, whose keys are the game's.
    if (Array.isArray(marker.options.categories)) {
        return "loose-loot";
    }
    if (layerKey === undefined) {
        return undefined;
    }
    return KINDS[layerKey] ?? (TYPED_KIND.exec(layerKey)?.[1] as PinKind | undefined);
}

function popupText(marker: L.Marker): string {
    let content = marker.getPopup()?.getContent();
    if (typeof content === "function") {
        content = content(marker);
    }
    if (typeof content === "string") {
        content = new DOMParser().parseFromString(content, "text/html").body;
    }
    // The blocks are lines of their own in the popup: their words must not run together.
    const blocks = [...(content?.childNodes ?? [])].map((node) => node.textContent);
    const text = blocks.join(" ").replace(/\s+/g, " ").trim();
    return text.length > NAME_LENGTH ? `${text.slice(0, NAME_LENGTH).trimEnd()}…` : text;
}

// Set on the pins the player made, which have no height and so no `position`.
export const ownPin = (marker: L.Marker) => marker.options.ownPin as { id: string; map: string } | undefined;

// Which place of the notebook a marker of the map is; null for what isn't a pin.
export function pinPlace(marker: L.Marker, layerKey: string | undefined, mapKey: string): PinPlace | null {
    const own = ownPin(marker);
    if (own) {
        return { place: { kind: "ownPin", pinId: own.id, map: own.map }, name: String(marker.options.title) };
    }
    const spot = marker.options.position as Position | undefined;
    if (!spot) {
        return null;
    }
    const position = { x: spot.x, y: spot.y, z: spot.z }; // a BTR stop's has its name too
    const map = baseMapKey(mapKey);

    const content = marker.getPopup()?.getContent();
    const known = content instanceof HTMLElement ? popupObjective(content) : undefined;
    if (known) {
        const { quest, objective } = known;
        return {
            place: { kind: "objectivePin", objectiveId: objective.id, map, position },
            name: `${quest.name}: ${objective.description || (objective.questItem?.name ?? "")}`,
        };
    }

    const pin = pinKind(marker, layerKey);
    if (!pin) {
        return null;
    }
    const { title } = marker.options;
    const name = (typeof title === "string" && title) || popupText(marker) || pin;
    return { place: { kind: "pin", pin, map, position }, name };
}
