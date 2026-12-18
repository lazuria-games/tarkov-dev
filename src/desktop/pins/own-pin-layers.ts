import L from "leaflet";

import { goToSpots } from "../map/go-to";
import { floorLabel, floorOf, isFloorLayer, showFloor, shownFloor } from "./floors";
import { PIN_SIZE, pinHtml } from "./pin-icons";
import { outlineOf, toLatLng } from "./shape-geometry";
import { CUSTOMIZED, type OwnPin, type PinGroup } from "./types";

export type OwnPinLayers = {
    update: (pins: OwnPin[], editedId: string | null) => void; // the edited one isn't drawn, its row stays
    goTo: (id: string) => void; // shows its row and floor, moves there, opens the popup
    showRow: (group: PinGroup | null) => void; // turns the row on, for good
    stop: () => void; // layers and rows go
};

const ROW_NAME = "My pins";
// Pins just above the page's (600), shapes just above its outlines (400).
const PIN_PANE = { name: "own-pins", zIndex: "610" };
const SHAPE_PANE = { name: "own-shapes", zIndex: "410" };
const OFF_FLOOR = "desktop-off-floor";
const SEARCHED_AWAY = "not-shown"; // the class of the page's
const FILL_PART = 1 / 4; // of the edge's opacity

type Row = { key: string; layer: L.LayerGroup };
type Drawn = { pin: OwnPin; group: string; floor: string | null; marker: L.Marker; shape: L.Path | null };

const groupOf = (group: PinGroup | null): string => group ?? CUSTOMIZED;
const rowKey = (group: string): string => `own_${group}`;

// What the page remembers of its layer list.
function savedKeys(name: "hiddenLayers" | "collapsedGroups"): unknown[] {
    try {
        const keys: unknown = JSON.parse(localStorage.getItem("savedMapSettings") ?? "null")?.[name];
        return Array.isArray(keys) ? keys : [];
    } catch {
        return [];
    }
}

function drawShape(pin: OwnPin): L.Path | null {
    if (!pin.shape) {
        return null;
    }
    const isLine = pin.shape.kind === "line";
    const opacity = pin.opacity / 100;
    return (isLine ? L.polyline : L.polygon)(outlineOf(pin.spot, pin.shape).map(toLatLng), {
        pane: SHAPE_PANE.name,
        color: pin.color,
        weight: pin.width,
        opacity,
        fill: pin.filled && !isLine,
        fillOpacity: opacity * FILL_PART,
        bubblingMouseEvents: false, // or the map's click would close the popup again
        categories: [], // see the marker's
    });
}

function popupButton(text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "desktop-own-pin-edit";
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
}

function popupOf(pin: OwnPin, where: string, onEdit: () => void, onCopy: () => void): HTMLElement {
    const content = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = pin.name;
    const place = document.createElement("div");
    place.className = "desktop-own-pin-where";
    place.textContent = where;
    const actions = document.createElement("div");
    actions.className = "desktop-own-pin-actions";
    actions.append(popupButton("Edit", onEdit), popupButton("Copy", onCopy));
    content.append(name, place, actions);
    return content;
}

// Draws the player's saved pins, in a row of their own in each group of the page's layer control.
type Options = { floors: string[]; onEdit: (id: string) => void; onCopy: (id: string) => void };

export function showOwnPins(map: L.Map, options: Options): OwnPinLayers {
    const control = map.layerControl;
    const container = control.getContainer();
    for (const { name, zIndex } of [PIN_PANE, SHAPE_PANE]) {
        if (!map.getPane(name)) {
            map.createPane(name).style.zIndex = zIndex;
        }
    }

    const rows = new Map<string, Row>(); // by group
    const drawn = new Map<string, Drawn>(); // by the pin's id
    let floorShown = shownFloor(map);

    const fade = ({ floor, marker, shape }: Drawn) => {
        for (const element of [marker.getElement(), shape?.getElement()]) {
            element?.classList.toggle(OFF_FLOOR, floor !== floorShown);
        }
    };
    const showItsFloor = ({ floor }: Drawn) => {
        if (floor !== floorShown) {
            showFloor(map, floor);
        }
    };
    const floorChanged = ({ type, layer }: { type: string; layer: L.Layer }) => {
        if (isFloorLayer(layer)) {
            // The page shows a floor before it puts it in the control, where `shownFloor` looks.
            floorShown = type === "layeradd" ? String(layer.options.name) : shownFloor(map);
            drawn.forEach(fade);
        }
    };

    const draw = (pin: OwnPin) => {
        const group = groupOf(pin.group);
        const floor = floorOf(pin, options.floors);
        const marker = L.marker(toLatLng(pin.spot), {
            pane: PIN_PANE.name,
            icon: L.divIcon({
                className: "desktop-own-pin-marker",
                html: pinHtml(pin),
                iconSize: [PIN_SIZE, PIN_SIZE],
                popupAnchor: [0, -PIN_SIZE / 2],
            }),
            title: pin.name,
            riseOnHover: true,
            ownPin: { id: pin.id, map: pin.map },
            // The page reads them of everything in a row of "Loose Loot" that is turned off.
            categories: [],
        });
        const one: Drawn = { pin, group, floor, marker, shape: drawShape(pin) };
        // Before the popup is bound, so that the floor is shown first.
        marker.on("click", () => showItsFloor(one));
        const where = options.floors.length > 0 ? `${group} · ${floorLabel(floor)}` : group;
        marker.bindPopup(
            popupOf(
                pin,
                where,
                () => options.onEdit(pin.id),
                () => options.onCopy(pin.id),
            ),
        );
        one.shape?.on("click", () => {
            showItsFloor(one);
            marker.openPopup();
        });
        // Leaflet makes their elements anew each time.
        for (const layer of [marker, one.shape]) {
            layer?.on("add", () => fade(one));
        }
        drawn.set(pin.id, one);
        const { layer } = rows.get(group) as Row;
        if (one.shape) {
            layer.addLayer(one.shape);
        }
        layer.addLayer(marker);
    };
    const erase = ({ pin, group, marker, shape }: Drawn) => {
        drawn.delete(pin.id);
        const { layer } = rows.get(group) as Row;
        layer.removeLayer(marker);
        if (shape) {
            layer.removeLayer(shape);
        }
    };

    // Rows turned off or on since. The page saves that too, but only a moment later.
    const turnedOff = new Map<string, boolean>();
    const isOff = (key: string) => turnedOff.get(key) ?? savedKeys("hiddenLayers").includes(key);
    const rowToggled = (event: Event) => {
        const { key, checked } = (event as CustomEvent<{ key: string; checked: boolean }>).detail;
        turnedOff.set(key, !checked);
    };
    const groupToggled = (event: Event) => {
        const { key, checked } = (event as CustomEvent<{ key: string; checked: boolean }>).detail;
        const row = rows.get(key);
        if (row) {
            turnedOff.set(row.key, !checked);
        }
    };
    // The control builds its list again with every row that comes or goes, and closes the groups that were
    // closed when their rows were added. Ours come and go while the player looks at the list.
    const groupClosed = (event: Event) => {
        const { key, collapsed } = (event as CustomEvent<{ key: string; collapsed: boolean }>).detail;
        for (const { group } of control._layers) {
            // The page gives its floors no key, and the event says "undefined" then.
            if (String(group.key) === key) {
                group.collapsed = collapsed;
            }
        }
    };

    // Each row last in its group. The page throws whole groups away and adds its own rows anew whenever its
    // data changes.
    const placeRows = () => {
        for (const [group, { key, layer }] of rows) {
            const inGroup = control._layers.filter((entry) => entry.group.key === group);
            const index = inGroup.findIndex((entry) => entry.layer === layer);
            if (index >= 0 && index === inGroup.length - 1) {
                continue;
            }
            if (index >= 0) {
                control.removeLayer(layer);
            } else if (!isOff(key)) {
                map.addLayer(layer);
            }
            control.addOverlay(layer, ROW_NAME, {
                groupKey: group,
                groupName: group,
                layerKey: key,
                groupCollapsed: savedKeys("collapsedGroups").includes(group),
            });
        }
    };
    const removeRow = ({ layer }: Row) => {
        control.removeLayer(layer);
        layer.remove();
    };

    const showRow = (group: PinGroup | null) => {
        const key = rowKey(groupOf(group));
        if (isOff(key)) {
            // As if the player had clicked it: the page forgets that it was off.
            container.dispatchEvent(new CustomEvent("layerToggle", { detail: { key, checked: true } }));
        }
        placeRows();
        const layer = rows.get(groupOf(group))?.layer;
        if (layer && !map.hasLayer(layer)) {
            map.addLayer(layer);
        }
    };

    // The map's search hides what doesn't match by name. A shape has none, and the page leaves shapes hidden
    // when the search is over. So each follows its pin.
    const followSearch = () => {
        for (const { marker, shape } of drawn.values()) {
            const isHidden = marker.getElement()?.classList.contains(SEARCHED_AWAY) ?? false;
            shape?.getElement()?.classList.toggle(SEARCHED_AWAY, isHidden);
        }
    };

    let stopGoing: (() => void) | null = null;

    const rowObserver = new MutationObserver(placeRows);
    rowObserver.observe(control._overlaysList, { childList: true });
    const searchObserver = new MutationObserver(followSearch);
    searchObserver.observe(map.getPane(PIN_PANE.name) as HTMLElement, {
        attributeFilter: ["class"],
        subtree: true,
    });
    container.addEventListener("layerToggle", rowToggled);
    container.addEventListener("groupToggle", groupToggled);
    container.addEventListener("groupCollapseToggle", groupClosed);
    map.on("layeradd layerremove", floorChanged);

    return {
        update: (pins, editedId) => {
            const toDraw = new Map(pins.filter(({ id }) => id !== editedId).map((pin) => [pin.id, pin]));
            for (const one of [...drawn.values()]) {
                if (toDraw.get(one.pin.id) !== one.pin) {
                    erase(one);
                }
            }
            const groups = new Set(pins.map((pin) => groupOf(pin.group)));
            for (const [group, row] of [...rows]) {
                if (!groups.has(group)) {
                    removeRow(row);
                    rows.delete(group);
                }
            }
            for (const group of groups) {
                if (!rows.has(group)) {
                    const key = rowKey(group);
                    rows.set(group, { key, layer: Object.assign(L.layerGroup(), { key }) });
                }
            }
            for (const pin of toDraw.values()) {
                if (!drawn.has(pin.id)) {
                    draw(pin);
                }
            }
            placeRows();
        },
        goTo: (id) => {
            const one = drawn.get(id);
            if (!one) {
                return;
            }
            showRow(one.pin.group);
            showItsFloor(one);
            stopGoing?.();
            stopGoing = goToSpots(map, [toLatLng(one.pin.spot)]);
            one.marker.openPopup();
        },
        showRow,
        stop: () => {
            stopGoing?.();
            rowObserver.disconnect();
            searchObserver.disconnect();
            container.removeEventListener("layerToggle", rowToggled);
            container.removeEventListener("groupToggle", groupToggled);
            container.removeEventListener("groupCollapseToggle", groupClosed);
            map.off("layeradd layerremove", floorChanged);
            rows.forEach(removeRow);
            rows.clear();
            drawn.clear();
        },
    };
}
