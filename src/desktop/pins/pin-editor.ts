import L from "leaflet";

import {
    addPoint,
    cancelDrawing,
    finishDrawing,
    insertPoint,
    moveAll,
    movePin,
    movePoint,
    removePoint,
    setRadius,
    takePointBack,
} from "./draft";
import { PIN_SIZE, pinHtml } from "./pin-icons";
import { distance, middle, outlineOf, toLatLng, toSpot } from "./shape-geometry";
import type { Draft, OwnPin, PinShape, Spot } from "./types";
import "./pin-editor.css";

export type PinEditor = { update: (draft: Draft) => void; stop: () => void };

const PANE = "pin-editor";
const SAME_PLACE = 6; // px
const DRAG_STARTS = 3; // px, as for Leaflet's own drags
// Leaflet adds a marker's height on the screen to these, and gives the shape's SVG 200.
const ABOVE = { dot: 10_000, square: 20_000, pin: 30_000 };

// What dragging something this far does to a draft.
type Change = (draft: Draft, by: Spot) => Draft;
// Given the draft at the press. The change is then also made to the newest draft, at the release.
type Grip = (base: Draft) => Change;

const moved = (spot: Spot, by: Spot): Spot => toSpot({ lat: spot.z + by.z, lng: spot.x + by.x } as L.LatLng);

function cornersOf(spot: Spot, shape: PinShape): Spot[] {
    return shape.kind === "circle" ? [{ x: spot.x + shape.radius, z: spot.z }] : shape.points;
}

function middlesOf(spot: Spot, shape: PinShape): Spot[] {
    if (shape.kind === "circle") return [];
    const outline = outlineOf(spot, shape);
    const ends = shape.kind === "area" ? [...outline.slice(1), outline[0]] : outline.slice(1);
    return ends.map((end, index) => middle(outline[index], end));
}

const pointCount = (shape: PinShape | null) => (shape && shape.kind !== "circle" ? shape.points.length : 0);

const gripPin: Grip = (base) => (draft, by) => movePin(draft, moved(base.pin.spot, by));
const gripShape: Grip = () => moveAll;

// A corner's number says nothing about a shape that came in place of the one grabbed.
const onSameShape =
    ({ pin: { shape } }: Draft, change: Change): Change =>
    (draft, by) =>
        draft.pin.shape?.kind === shape?.kind && pointCount(draft.pin.shape) === pointCount(shape)
            ? change(draft, by)
            : draft;

const gripSquare =
    (index: number): Grip =>
    (base) => {
        const { spot, shape } = base.pin;
        if (!shape) return (draft) => draft;
        const from = cornersOf(spot, shape)[index];
        return onSameShape(base, (draft, by) =>
            shape.kind === "circle"
                ? setRadius(draft, distance(spot, moved(from, by)))
                : movePoint(draft, index, moved(from, by)),
        );
    };

const gripDot =
    (index: number): Grip =>
    (base) => {
        const { spot, shape } = base.pin;
        if (!shape) return (draft) => draft;
        const from = middlesOf(spot, shape)[index];
        // A line's first middle comes before its first point, an area's after.
        const place = shape.kind === "area" ? index + 1 : index;
        return onSameShape(base, (draft, by) => insertPoint(draft, place, moved(from, by)));
    };

const styleOf = ({ color, width, opacity, filled }: OwnPin, kind: PinShape["kind"]) => ({
    color,
    weight: width,
    opacity: opacity / 100,
    fill: filled && kind !== "line",
    fillOpacity: opacity / 400,
});

// Where the next line of the drawing starts. A line begins at its pin.
function lastPlaced({ pin, drawing }: Draft): Spot | null {
    if (!drawing) return null;
    const { kind, points } = drawing;
    if (points.length) return points[points.length - 1];
    return kind === "line" ? pin.spot : null;
}

// Makes clicks mean places on the map. Returns a function that puts everything back.
function startPlacing(map: L.Map): () => void {
    const zooms = map.doubleClickZoom.enabled();
    map.doubleClickZoom.disable();
    map.getContainer().classList.add("desktop-placing");
    return () => {
        map.getContainer().classList.remove("desktop-placing");
        if (zooms) map.doubleClickZoom.enable();
    };
}

function closePopup(map: L.Map): boolean {
    // Leaflet's own: the last popup opened, also once it is closed.
    const popup = (map as L.Map & { _popup?: L.Popup })._popup;
    if (!popup?.isOpen()) return false;
    popup.remove();
    return true;
}

// What keeps a key for itself. After a choice in the form the focus stays on it, and the drawing goes on.
const KEEPS: Record<string, string> = {
    Backspace: 'select, textarea, input:not([type="range"], [type="color"], [type="checkbox"])',
    Enter: 'select, textarea, button, input:not([type="range"])',
};

// Leaves the map's own search or coordinates, if the focus is there.
function leaveMapField(map: L.Map, target: Element | null): boolean {
    const field = target?.closest<HTMLElement>("input, textarea");
    if (!field || !map.getContainer().contains(field)) return false;
    field.blur();
    return true;
}

// `onKey` says whether it used the key. Returns a function that stops listening.
function listenToKeys(map: L.Map, onKey: (key: string) => boolean): () => void {
    const listener = (event: KeyboardEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (event.defaultPrevented || target?.closest('[role="dialog"]')) return;
        if (KEEPS[event.key] && target?.closest(KEEPS[event.key])) return;
        // Esc held down would give up the drawing and then the whole edit.
        if (event.repeat && event.key !== "Backspace") return;
        // An open popup is what Esc is for, wherever the focus is.
        const usedByMap = event.key === "Escape" && (closePopup(map) || leaveMapField(map, target));
        if (usedByMap || onKey(event.key)) event.preventDefault();
    };
    // Not on the document: there Leaflet's listener may come first, and it uses up every Esc once the
    // map has had a popup, open or not.
    const root = document.documentElement;
    root.addEventListener("keydown", listener);
    return () => root.removeEventListener("keydown", listener);
}

// Draws the draft on the map with handles to change it. The owner keeps the draft: it hears of every
// change and hands the newest one to `update`.
export function showDraft(
    map: L.Map,
    start: Draft,
    options: { onChange: (draft: Draft) => void; onCancel: () => void },
): PinEditor {
    if (!map.getPane(PANE)) {
        // Above the pins gone to (660), below the popups (700).
        map.createPane(PANE).style.zIndex = "665";
    }

    let draft = start; // the newest one
    let drag: { change: Change; base: Draft; from: L.LatLng; x: number; y: number; by: Spot | null } | null = null;
    let pointer: L.PointTuple | null = null; // on the map's container
    let stopPlacing: (() => void) | null = null;
    let stopped = false;

    // --- Dragging

    const onDragMove = (event: MouseEvent) => {
        if (!drag) return;
        if (!(event.buttons & 1)) {
            endDrag(); // the button was let go where the window doesn't hear of it
            return;
        }
        if (!drag.by && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_STARTS) return;
        const { lat, lng } = map.mouseEventToLatLng(event);
        drag.by = toSpot({ lat: lat - drag.from.lat, lng: lng - drag.from.lng });
        document.body.classList.add("desktop-pin-dragging");
        // From the draft at the press, so that an update meanwhile changes nothing under the pointer.
        draw(drag.change(drag.base, drag.by));
    };
    const onDragUp = (event: MouseEvent) => {
        if (event.button === 0) endDrag();
    };
    // The browser would drag the icon's image or select text instead.
    const prevent = (event: Event) => event.preventDefault();

    const letGo = () => {
        drag = null;
        document.removeEventListener("mousemove", onDragMove);
        document.removeEventListener("mouseup", onDragUp);
        document.removeEventListener("dragstart", prevent);
        document.removeEventListener("selectstart", prevent);
        document.body.classList.remove("desktop-pin-dragging");
    };

    // Let go beside its handle, a drag ends with a click on the map.
    let clickTimer: ReturnType<typeof setTimeout> | undefined;
    const dropClick = (event: Event) => event.stopPropagation();
    const allowClicks = () => {
        clearTimeout(clickTimer);
        document.removeEventListener("click", dropClick, true);
    };
    const dropNextClick = () => {
        allowClicks();
        document.addEventListener("click", dropClick, true);
        clickTimer = setTimeout(allowClicks); // the browser sends it before
    };

    const endDrag = () => {
        if (!drag) return;
        const { change, base, by } = drag;
        letGo();
        if (by) dropNextClick();
        const next = by && draft.pin.id === base.pin.id ? change(draft, by) : draft;
        if (next === draft) draw(draft);
        else report(next);
    };

    // While drawing, the map gets every press and click, whatever is under it.
    const grab = (element: Element | undefined, grip: Grip) => {
        const target = element as HTMLElement;
        target.addEventListener("mousedown", (event) => {
            if (draft.drawing) return;
            event.stopPropagation(); // the map would move
            if (event.button !== 0) return;
            endDrag();
            const from = map.mouseEventToLatLng(event);
            drag = { change: grip(draft), base: draft, from, x: event.clientX, y: event.clientY, by: null };
            document.addEventListener("mousemove", onDragMove);
            document.addEventListener("mouseup", onDragUp);
            document.addEventListener("dragstart", prevent);
            document.addEventListener("selectstart", prevent);
        });
        for (const type of ["click", "dblclick", "contextmenu"]) {
            target.addEventListener(type, (event) => {
                if (!draft.drawing) L.DomEvent.stop(event);
            });
        }
    };

    // --- What is on the map

    const iconOf = (html: string) =>
        L.divIcon({ className: "desktop-draft-pin", html, iconSize: [PIN_SIZE, PIN_SIZE] });
    let pinLook = pinHtml(start.pin);
    const pinMarker = L.marker(toLatLng(start.pin.spot), {
        pane: PANE,
        icon: iconOf(pinLook),
        keyboard: false,
        zIndexOffset: ABOVE.pin,
    }).addTo(map);
    grab(pinMarker.getElement(), gripPin);

    let path: { layer: L.Path; closed: boolean } | null = null;
    let trail: L.Path | null = null;
    const squares: L.Marker[] = [];
    const dots: L.Marker[] = [];

    const handle = (kind: "square" | "dot", size: number, grip: Grip) => {
        const marker = L.marker([0, 0], {
            pane: PANE,
            icon: L.divIcon({ className: `desktop-draft-${kind}`, iconSize: [size, size] }),
            keyboard: false,
            zIndexOffset: ABOVE[kind],
        }).addTo(map);
        grab(marker.getElement(), grip);
        return marker;
    };
    const makeSquare = (index: number) => {
        const marker = handle("square", 12, gripSquare(index));
        marker.getElement()?.addEventListener("contextmenu", () => {
            if (!draft.drawing && !drag) report(removePoint(draft, index));
        });
        return marker;
    };
    const makeDot = (index: number) => handle("dot", 10, gripDot(index));

    // Elements are kept and moved: one may be under the pointer.
    const place = (markers: L.Marker[], spots: Spot[], make: (index: number) => L.Marker) => {
        for (const marker of markers.splice(spots.length)) marker.remove();
        spots.forEach((spot, index) => (markers[index] ??= make(index)).setLatLng(toLatLng(spot)));
    };

    const drawShape = (pin: OwnPin, shape: PinShape | null) => {
        const outline = shape ? outlineOf(pin.spot, shape).map(toLatLng) : [];
        const closed = shape?.kind !== "line";
        if (path && (outline.length < 2 || path.closed !== closed)) {
            path.layer.remove();
            path = null;
        }
        if (!shape || outline.length < 2) return;
        const style = styleOf(pin, shape.kind);
        if (path) {
            path.layer.setLatLngs(outline);
            path.layer.setStyle(style);
            return;
        }
        const pathOptions = { ...style, pane: PANE, className: "desktop-draft-shape" };
        const layer = (closed ? L.polygon(outline, pathOptions) : L.polyline(outline, pathOptions)).addTo(map);
        grab(layer.getElement(), gripShape);
        path = { layer, closed };
    };

    const drawTrail = () => {
        const from = lastPlaced(draft);
        if (!from || !pointer) {
            trail?.remove();
            trail = null;
            return;
        }
        const { lat, lng } = map.containerPointToLatLng(pointer);
        const ends: L.LatLngTuple[] = [toLatLng(from), [lat, lng]];
        const { color } = draft.pin;
        if (trail) {
            trail.setLatLngs(ends);
            trail.setStyle({ color });
            return;
        }
        trail = L.polyline(ends, {
            pane: PANE,
            className: "desktop-draft-trail",
            color,
            weight: 2,
            dashArray: "6 6",
            interactive: false,
        }).addTo(map);
    };

    const draw = ({ pin, drawing }: Draft) => {
        const look = pinHtml(pin);
        if (look !== pinLook) {
            pinLook = look;
            pinMarker.setIcon(iconOf(look));
        }
        pinMarker.setLatLng(toLatLng(pin.spot));
        const shape: PinShape | null = drawing ? { kind: drawing.kind, points: drawing.points } : pin.shape;
        drawShape(pin, shape);
        place(squares, shape ? cornersOf(pin.spot, shape) : [], makeSquare);
        place(dots, shape && !drawing ? middlesOf(pin.spot, shape) : [], makeDot);
        if (drawing) {
            stopPlacing ??= startPlacing(map);
        } else {
            stopPlacing?.();
            stopPlacing = null;
        }
        drawTrail();
    };

    const report = (next: Draft) => {
        if (next === draft) return;
        draft = next;
        draw(draft);
        options.onChange(draft);
    };

    // --- Drawing

    const onClick = ({ containerPoint, latlng }: L.MouseEvent) => {
        if (!draft.drawing) return;
        const last = lastPlaced(draft);
        // Also the second click of a double click.
        if (last && map.latLngToContainerPoint(toLatLng(last)).distanceTo(containerPoint) < SAME_PLACE) return;
        report(addPoint(draft, toSpot(latlng)));
    };
    const onDoubleClick = () => report(finishDrawing(draft));
    const onPointerMove = ({ containerPoint }: L.MouseEvent) => {
        pointer = [containerPoint.x, containerPoint.y];
        drawTrail();
    };
    const onPointerLeave = () => {
        pointer = null;
        drawTrail();
    };
    map.on("click", onClick);
    map.on("dblclick", onDoubleClick);
    map.on("mousemove", onPointerMove);
    map.on("move", drawTrail); // the map moved or zoomed under a pointer that rests
    map.getContainer().addEventListener("mouseleave", onPointerLeave);

    const stopKeys = listenToKeys(map, (key) => {
        if (key === "Escape") {
            if (draft.drawing) report(cancelDrawing(draft));
            else options.onCancel();
            return true;
        }
        if (!draft.drawing || (key !== "Enter" && key !== "Backspace")) return false;
        report(key === "Enter" ? finishDrawing(draft) : takePointBack(draft));
        return true;
    });

    draw(draft);

    return {
        update: (next) => {
            if (stopped || next === draft) return;
            draft = next;
            if (!drag) draw(draft);
        },
        stop: () => {
            if (stopped) return;
            stopped = true;
            letGo();
            allowClicks();
            stopKeys();
            map.off("click", onClick);
            map.off("dblclick", onDoubleClick);
            map.off("mousemove", onPointerMove);
            map.off("move", drawTrail);
            map.getContainer().removeEventListener("mouseleave", onPointerLeave);
            stopPlacing?.();
            for (const layer of [pinMarker, path?.layer, trail, ...squares, ...dots]) layer?.remove();
        },
    };
}

// The next click on the map is the spot. Returns a function that stops asking.
export function askForSpot(map: L.Map, options: { onSpot: (spot: Spot) => void; onGiveUp: () => void }): () => void {
    let stopped = false;
    const stop = () => {
        if (stopped) return;
        stopped = true;
        map.off("click", onClick);
        stopKeys();
        stopPlacing();
    };
    const onClick = ({ latlng }: L.MouseEvent) => {
        stop();
        options.onSpot(toSpot(latlng));
    };
    const stopPlacing = startPlacing(map);
    const stopKeys = listenToKeys(map, (key) => {
        if (key !== "Escape") return false;
        stop();
        options.onGiveUp();
        return true;
    });
    map.on("click", onClick);
    return stop;
}
