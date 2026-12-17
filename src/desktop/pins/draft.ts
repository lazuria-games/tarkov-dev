import { defaultLook, MIN_POINTS, type Draft, type OwnPin, type PinShape, type ShapeKind, type Spot } from "./types";

type Drawing = NonNullable<Draft["drawing"]>;
type Fields = Partial<Pick<OwnPin, "name" | "icon" | "group" | "floor" | "color" | "width" | "opacity" | "filled">>;

const sameSpot = (a: Spot, b: Spot) => a.x === b.x && a.z === b.z;
const shift = (spot: Spot, by: Spot): Spot => ({ x: spot.x + by.x, z: spot.z + by.z });

const withPin = (draft: Draft, pin: Partial<OwnPin>): Draft => ({ ...draft, pin: { ...draft.pin, ...pin } });

function shiftShape(shape: PinShape | null, by: Spot): PinShape | null {
    if (!shape || shape.kind === "circle") return shape;
    return { kind: shape.kind, points: shape.points.map((point) => shift(point, by)) };
}

// The points the player can change now: the unfinished ones, or the shape's.
function activePoints(draft: Draft): Spot[] | null {
    if (draft.drawing) return draft.drawing.points;
    const shape = draft.pin.shape;
    return shape && shape.kind !== "circle" ? shape.points : null;
}

function withPoints(draft: Draft, points: Spot[]): Draft {
    if (draft.drawing) return { ...draft, drawing: { ...draft.drawing, points } };
    const shape = draft.pin.shape;
    if (!shape || shape.kind === "circle") return draft;
    return withPin(draft, { shape: { kind: shape.kind, points } });
}

export function newDraft(id: string, map: string, spot: Spot, floor: string | null): Draft {
    return {
        pin: { id, map, name: "", spot, floor, ...defaultLook },
        isNew: true,
        kept: { line: [], area: [], radius: null },
        drawing: null,
    };
}

export function editDraft(pin: OwnPin): Draft {
    return { pin, isNew: false, kept: { line: [], area: [], radius: null }, drawing: null };
}

// A new pin like `pin` in everything but its place: the shape goes along with it.
export function copyDraft(pin: OwnPin, id: string, spot: Spot, floor: string | null): Draft {
    const copy: Draft = {
        pin: { ...pin, id, floor },
        isNew: true,
        kept: { line: [], area: [], radius: null },
        drawing: null,
    };
    const moved = moveAll(copy, { x: spot.x - pin.spot.x, z: spot.z - pin.spot.z });
    // Exactly where it was asked, whatever the sums rounded.
    return withPin(moved, { spot });
}

export function withFields(draft: Draft, fields: Fields): Draft {
    const keys = Object.keys(fields) as (keyof Fields)[];
    if (keys.every((key) => draft.pin[key] === fields[key])) return draft;
    return withPin(draft, fields);
}

// Puts a finished shape away under its kind.
function keep(kept: Draft["kept"], shape: PinShape | null): Draft["kept"] {
    if (!shape) return kept;
    if (shape.kind === "circle") return { ...kept, radius: shape.radius };
    return { ...kept, [shape.kind]: shape.points };
}

export function chooseShape(draft: Draft, kind: ShapeKind | null, radius: number): Draft {
    if (draft.drawing ? draft.drawing.kind === kind : draft.pin.shape?.kind === (kind ?? undefined)) return draft;
    if (!draft.drawing && !draft.pin.shape && !kind) return draft;

    // A drawing with enough points counts as finished, one with fewer is dropped for what was there before.
    const settled = canFinish(draft) ? finishDrawing(draft) : cancelDrawing(draft);
    const before = settled.pin.shape;
    const kept = keep(draft.kept, before);
    const base = { ...draft, kept, drawing: null };

    if (!kind) return { ...withPin(base, { shape: null }) };
    if (kind === "circle") return withPin(base, { shape: { kind, radius: kept.radius ?? radius } });
    if (kept[kind].length >= MIN_POINTS[kind]) return withPin(base, { shape: { kind, points: kept[kind] } });
    return { ...withPin(base, { shape: null }), drawing: { kind, points: [], before } };
}

export function drawAgain(draft: Draft): Draft {
    const shape = draft.pin.shape;
    if (draft.drawing) {
        return draft.drawing.points.length ? { ...draft, drawing: { ...draft.drawing, points: [] } } : draft;
    }
    if (!shape || shape.kind === "circle") return draft;
    return { ...withPin(draft, { shape: null }), drawing: { kind: shape.kind, points: [], before: shape } };
}

export function addPoint(draft: Draft, spot: Spot): Draft {
    if (!draft.drawing) return draft;
    return withPoints(draft, [...draft.drawing.points, spot]);
}

export function takePointBack(draft: Draft): Draft {
    if (!draft.drawing?.points.length) return draft;
    return withPoints(draft, draft.drawing.points.slice(0, -1));
}

export function canFinish(draft: Draft): boolean {
    return !!draft.drawing && draft.drawing.points.length >= MIN_POINTS[draft.drawing.kind];
}

export function finishDrawing(draft: Draft): Draft {
    const { drawing } = draft;
    if (!drawing || !canFinish(draft)) return draft;
    return { ...withPin(draft, { shape: { kind: drawing.kind, points: drawing.points } }), drawing: null };
}

export function cancelDrawing(draft: Draft): Draft {
    if (!draft.drawing) return draft;
    return { ...withPin(draft, { shape: draft.drawing.before }), drawing: null };
}

export function movePin(draft: Draft, spot: Spot): Draft {
    return sameSpot(draft.pin.spot, spot) ? draft : withPin(draft, { spot });
}

export function moveAll(draft: Draft, by: Spot): Draft {
    if (!by.x && !by.z) return draft;
    const drawing: Drawing | null = draft.drawing && {
        ...draft.drawing,
        points: draft.drawing.points.map((point) => shift(point, by)),
        before: shiftShape(draft.drawing.before, by),
    };
    const moveKept = (points: Spot[]) => points.map((point) => shift(point, by));
    return {
        ...draft,
        pin: { ...draft.pin, spot: shift(draft.pin.spot, by), shape: shiftShape(draft.pin.shape, by) },
        kept: { ...draft.kept, line: moveKept(draft.kept.line), area: moveKept(draft.kept.area) },
        drawing,
    };
}

export function movePoint(draft: Draft, index: number, spot: Spot): Draft {
    const points = activePoints(draft);
    if (!points || !Number.isInteger(index) || index < 0 || index >= points.length) return draft;
    if (sameSpot(points[index], spot)) return draft;
    return withPoints(
        draft,
        points.map((point, at) => (at === index ? spot : point)),
    );
}

export function insertPoint(draft: Draft, index: number, spot: Spot): Draft {
    const points = activePoints(draft);
    if (!points || !Number.isInteger(index) || index < 0 || index > points.length) return draft;
    return withPoints(draft, [...points.slice(0, index), spot, ...points.slice(index)]);
}

export function removePoint(draft: Draft, index: number): Draft {
    const points = activePoints(draft);
    if (!points || !Number.isInteger(index) || index < 0 || index >= points.length) return draft;
    const shape = draft.pin.shape;
    if (!draft.drawing && shape && shape.kind !== "circle" && points.length <= MIN_POINTS[shape.kind]) return draft;
    return withPoints(
        draft,
        points.filter((_point, at) => at !== index),
    );
}

export function setRadius(draft: Draft, radius: number): Draft {
    const shape = draft.pin.shape;
    if (draft.drawing || shape?.kind !== "circle") return draft;
    const next = Math.max(1, Math.round(radius * 10) / 10);
    return next === shape.radius ? draft : withPin(draft, { shape: { kind: "circle", radius: next } });
}

export function canSave(draft: Draft): boolean {
    return !draft.drawing || canFinish(draft);
}

export function pinToSave(draft: Draft): OwnPin {
    // Too few points is not meant to be saved; the shape before is the safe fallback.
    const done = draft.drawing ? (canFinish(draft) ? finishDrawing(draft) : cancelDrawing(draft)) : draft;
    return { ...done.pin, name: done.pin.name.trim() || "Pin" };
}
