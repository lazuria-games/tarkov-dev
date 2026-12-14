import { baseMapKey } from "../quests/quest-maps";
import { isPlainObject } from "../tracker/import";
import { isPinIcon } from "./pin-icons";
import { defaultLook, MIN_POINTS, OPACITY, type OwnPin, PIN_GROUPS, type PinShape, type Spot, WIDTH } from "./types";

const NAME_LENGTH = 80;
const COLOR = /^#[0-9a-f]{6}$/i;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isNumber = (value: unknown): value is number => Number.isFinite(value);

const wholeIn = ({ min, max }: { min: number; max: number }, value: unknown, fallback: number): number =>
    isNumber(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;

function readSpot(raw: unknown): Spot | null {
    return isPlainObject(raw) && isNumber(raw.x) && isNumber(raw.z) ? { x: raw.x, z: raw.z } : null;
}

function readShape(raw: unknown): PinShape | null {
    if (!isPlainObject(raw)) {
        return null;
    }
    const { kind, radius } = raw;
    if (kind === "circle") {
        return isNumber(radius) && radius > 0 ? { kind, radius } : null;
    }
    if (kind !== "line" && kind !== "area") {
        return null;
    }
    const points = (Array.isArray(raw.points) ? raw.points : []).map(readSpot).filter((spot) => spot !== null);
    return points.length >= MIN_POINTS[kind] ? { kind, points } : null;
}

function readPin(raw: unknown): OwnPin | null {
    if (!isPlainObject(raw)) {
        return null;
    }
    const { id, map, name, icon, floor, color, filled } = raw;
    const spot = readSpot(raw.spot);
    if (!isText(id) || !isText(map) || !spot) {
        return null;
    }
    return {
        id,
        map: baseMapKey(map),
        // By whole characters: half an emoji can't be saved.
        name: isText(name) ? [...name].slice(0, NAME_LENGTH).join("") : "Pin",
        icon: typeof icon === "string" && isPinIcon(icon) ? icon : defaultLook.icon,
        group: PIN_GROUPS.find((group) => group === raw.group) ?? defaultLook.group,
        // Also one the map doesn't have, see floorOf.
        floor: isText(floor) ? floor : null,
        spot,
        color: typeof color === "string" && COLOR.test(color) ? color.toLowerCase() : defaultLook.color,
        shape: readShape(raw.shape),
        width: wholeIn(WIDTH, raw.width, defaultLook.width),
        opacity: wholeIn(OPACITY, raw.opacity, defaultLook.opacity),
        filled: typeof filled === "boolean" ? filled : defaultLook.filled,
    };
}

// Reads the own pins of the progress file. What can be repaired in a pin is; a pin that can't be
// placed on a map loses only itself.
export function sanitizePins(raw: unknown): OwnPin[] {
    const kept = new Map<string, OwnPin>();
    for (const entry of Array.isArray(raw) ? raw : []) {
        const pin = readPin(entry);
        if (pin && !kept.has(pin.id)) {
            kept.set(pin.id, pin);
        }
    }
    return [...kept.values()];
}
