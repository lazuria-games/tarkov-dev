import type { Position } from "../quests/quest-pins";
import { isPlainObject } from "../tracker/import";
import { isWebAddress } from "../shell/web-address";
import { byAddedAt } from "./places";
import type { Notebook, Photo, PhotoPlace, PinKind } from "./types";

// A record, not a list: adding a kind to the type makes this fail to compile until it is listed here.
const PIN_KINDS: Record<PinKind, true> = {
    "spawn": true,
    "container": true,
    "loose-loot": true,
    "stationarygun": true,
    "btr-stop": true,
    "transit": true,
    "extract_pmc": true,
    "extract_scav": true,
    "extract_shared": true,
    "lock": true,
    "switch": true,
    "hazard": true,
};

// The id names the photo's file; the Rust side accepts this shape only.
const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isPinKind = (value: unknown): value is PinKind =>
    typeof value === "string" && Object.prototype.hasOwnProperty.call(PIN_KINDS, value);

const isAddress = (value: unknown): value is string => typeof value === "string" && isWebAddress(value);

function readPosition(raw: unknown): Position | null {
    if (!isPlainObject(raw)) {
        return null;
    }
    const { x, y, z } = raw;
    const isCoordinate = (value: unknown): value is number => Number.isFinite(value);
    return isCoordinate(x) && isCoordinate(y) && isCoordinate(z) ? { x, y, z } : null;
}

function readPlace(raw: unknown): PhotoPlace | null {
    if (!isPlainObject(raw)) {
        return null;
    }
    const { kind, questId, objectiveId, pin, pinId, map } = raw;
    if (kind === "quest") {
        return isText(questId) ? { kind, questId } : null;
    }
    if (kind === "objective") {
        return isText(objectiveId) ? { kind, objectiveId } : null;
    }
    if (kind === "ownPin") {
        return isText(pinId) && isText(map) ? { kind, pinId, map } : null;
    }
    const position = readPosition(raw.position);
    if (!position || !isText(map)) {
        return null;
    }
    if (kind === "objectivePin") {
        return isText(objectiveId) ? { kind, objectiveId, map, position } : null;
    }
    return kind === "pin" && isPinKind(pin) ? { kind, pin, map, position } : null;
}

function readPhoto(raw: unknown): Photo | null {
    if (!isPlainObject(raw)) {
        return null;
    }
    const { id, address, placeName, addedAt } = raw;
    const place = readPlace(raw.place);
    const onlineOnly = raw.onlineOnly === true;
    if (typeof id !== "string" || !PHOTO_ID.test(id) || !place) {
        return null;
    }
    if (address === undefined ? onlineOnly : !isAddress(address)) {
        return null;
    }
    return {
        id,
        place,
        // Neither is worth losing a photo for.
        placeName: typeof placeName === "string" ? placeName : "",
        ...(isAddress(address) && { address }),
        ...(onlineOnly && { onlineOnly }),
        addedAt: typeof addedAt === "number" && Number.isFinite(addedAt) ? addedAt : 0,
    };
}

// Reads the notes and the photos of the progress file. A damaged note or photo loses only itself.
export function sanitizeNotebook(notes: unknown, photos: unknown): Notebook {
    const kept = new Map<string, Photo>();
    for (const raw of Array.isArray(photos) ? photos : []) {
        const photo = readPhoto(raw);
        if (photo && !kept.has(photo.id)) {
            kept.set(photo.id, photo);
        }
    }
    return {
        notes: Object.fromEntries(
            Object.entries(isPlainObject(notes) ? notes : {}).filter((entry): entry is [string, string] =>
                isText(entry[1]),
            ),
        ),
        photos: [...kept.values()].sort(byAddedAt),
    };
}
