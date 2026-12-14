/// <reference lib="es2021.weakref" />
import L from "leaflet";

import type { Photo, PhotoPlace } from "../notebook/types";
import { photoSource } from "../photos/photo-source";
import { ownPin, type PinPlace, pinPlace } from "./pin-place";
import { popupObjective } from "./pin-popup";
import "./pin-photos.css";

export type OpenPin = { host: HTMLElement; popup: L.Popup; pin: PinPlace };

const RING = "desktop-has-photos";
const PREVIEW_SIDE = 320;
const PREVIEW_GAP = 8; // to the pin and to the map's edges

// `move` as well: the map can slide on under a pointer that stands still.
const MOVES = "movestart zoomstart move";

type Watched = {
    pin: PinPlace;
    popup: L.Popup; // the one whose content gets the host
    named: L.Popup | null; // the popup made here, for a pin that had none
    host: HTMLElement | null; // made when the popup first opens: most never do
    ringed: boolean;
};

const isQuestPin = (marker: L.Marker): boolean => {
    const content = marker.getPopup()?.getContent();
    return content instanceof HTMLElement && popupObjective(content) !== undefined;
};

function putInPopup(popup: L.Popup, host: HTMLElement) {
    popup.getElement()?.querySelector(".leaflet-popup-content")?.append(host);
}

// The first photo, and how many more there are. `onLoad` runs when its size is known.
function previewOf(photos: Photo[], onLoad: () => void): { element: HTMLElement; image: HTMLImageElement } {
    const [first] = photos;
    const element = document.createElement("div");
    element.className = "desktop-pin-preview";
    element.hidden = true;
    const image = document.createElement("img");
    image.alt = "";
    image.referrerPolicy = "no-referrer"; // set before the address, which the browser asks for at once
    image.addEventListener("load", onLoad);
    image.src = photoSource(first);
    element.append(image);
    if (photos.length > 1) {
        const more = document.createElement("span");
        more.textContent = `+${photos.length - 1}`;
        element.append(more);
    }
    return { element, image };
}

// Beside the pin, on the side of the map with more room.
function placePreview(map: L.Map, pinElement: HTMLElement, element: HTMLElement, image: HTMLImageElement) {
    const area = map.getContainer().getBoundingClientRect();
    // An extract's name sticks out of its element.
    const boxes = [pinElement, ...pinElement.children].map((box) => box.getBoundingClientRect());
    const left = Math.min(...boxes.map((box) => box.left)) - area.left;
    const right = Math.max(...boxes.map((box) => box.right)) - area.left;
    const onRight = area.width - right >= left;

    const room = (onRight ? area.width - right : left) - 2 * PREVIEW_GAP;
    image.style.maxWidth = `${Math.min(PREVIEW_SIDE, room)}px`;
    image.style.maxHeight = `${Math.min(PREVIEW_SIDE, area.height - 2 * PREVIEW_GAP)}px`;

    const { width, height } = element.getBoundingClientRect();
    const middle = boxes[0].top + boxes[0].height / 2 - area.top;
    const top = Math.max(PREVIEW_GAP, Math.min(middle - height / 2, area.height - height - PREVIEW_GAP));
    element.style.left = `${onRight ? right + PREVIEW_GAP : left - PREVIEW_GAP - width}px`;
    element.style.top = `${top}px`;
}

// Gives every pin of the map a place for photos in its popup, a ring when it has some, and the first
// one beside it when pointed at. Listens to the map, so the page doesn't know about it.
export function watchPins(
    map: L.Map,
    options: {
        mapKey: () => string; // read when a pin is added
        photosOf: (place: PhotoPlace) => Photo[]; // read when needed
        onOpen: (open: OpenPin | null) => void; // a pin's popup opened; null when it closed
    },
): { refresh: () => void; stop: () => void } {
    const pins = new WeakMap<L.Marker, Watched>();
    // Every pin ever prepared, for `stop`: one of a layer that is off can come back. Held weakly, as the
    // page throws its pins away and draws new ones whenever its data changes.
    const prepared = new Set<WeakRef<L.Marker>>();
    let open: OpenPin | null = null;
    let preview: { marker: L.Marker; element: HTMLElement } | null = null;

    // Most of the thousands of pins have no photos and never had: their elements aren't touched.
    const setRing = (marker: L.Marker, watched: Watched) => {
        const hasPhotos = options.photosOf(watched.pin.place).length > 0;
        if (hasPhotos || watched.ringed) {
            marker.getElement()?.classList.toggle(RING, hasPhotos);
            watched.ringed = hasPhotos;
        }
    };

    const hidePreview = () => {
        preview?.element.remove();
        preview = null;
    };
    const showPreview = (marker: L.Marker) => {
        hidePreview();
        const watched = pins.get(marker);
        const photos = watched ? options.photosOf(watched.pin.place) : [];
        if (photos.length === 0 || open?.pin === watched?.pin) {
            return;
        }
        const { element, image } = previewOf(photos, () => {
            const pinElement = marker.getElement();
            if (preview?.element === element && pinElement) {
                element.hidden = false;
                placePreview(map, pinElement, element, image);
            }
        });
        preview = { marker, element };
        map.getContainer().append(element);
    };
    const pointedAt = (event: { target: L.Marker }) => showPreview(event.target);

    // Leaflet fires this after it put the content in the popup and before it measures it. So the host is
    // part of the popup's width, whatever the content is and however often it is put there again.
    const contentUpdated = (event: { target: L.Popup }) => {
        const watched = pins.get(event.target._source as L.Marker);
        if (watched) {
            const host = hostOf(watched);
            host.style.height = ""; // kept since it last closed
            putInPopup(event.target, host);
        }
    };
    const hostOf = (watched: Watched): HTMLElement => {
        if (!watched.host) {
            watched.host = document.createElement("div");
            watched.host.className = "desktop-pin-photos";
        }
        return watched.host;
    };

    const popupOpened = ({ popup }: { popup: L.Popup }) => {
        hidePreview();
        const watched = pins.get(popup._source as L.Marker);
        if (!watched) {
            return;
        }
        if (watched.popup !== popup) {
            // The page bound another one since.
            watched.popup.off("contentupdate", contentUpdated);
            popup.on("contentupdate", contentUpdated);
            watched.popup = popup;
        }
        const host = hostOf(watched);
        if (!popup.getElement()?.contains(host)) {
            putInPopup(popup, host);
            popup.update();
        }
        open = { host, popup, pin: watched.pin };
        options.onOpen(open);
    };
    const popupClosed = ({ popup }: { popup: L.Popup }) => {
        if (open?.popup === popup) {
            // The photos go at once, and Leaflet takes a moment to fade the popup out: it must not shrink.
            open.host.style.height = `${open.host.offsetHeight}px`;
            open = null;
            options.onOpen(null);
        }
    };

    const prepare = (marker: L.Marker, layerKey: string | undefined) => {
        const pin = pinPlace(marker, layerKey, options.mapKey());
        if (!pin) {
            return;
        }
        let popup = marker.getPopup();
        let named: L.Popup | null = null;
        if (!popup) {
            const name = document.createElement("div");
            name.textContent = pin.name;
            popup = named = marker.bindPopup(name).getPopup() as L.Popup;
        }
        popup.on("contentupdate", contentUpdated);
        marker.on("mouseover", pointedAt);
        marker.on("mouseout", hidePreview);
        const watched = { pin, popup, named, host: null, ringed: false };
        pins.set(marker, watched);
        prepared.add(new WeakRef(marker));
        setRing(marker, watched);
        if (popup.isOpen()) {
            popupOpened({ popup });
        }
    };

    const prepareAll = (layer: L.Layer, layerKey: string) => {
        if (layer instanceof L.LayerGroup) {
            layer.eachLayer((inner) => prepareAll(inner, layerKey));
        } else if (layer instanceof L.Marker && !pins.has(layer)) {
            prepare(layer, layerKey);
        }
    };
    // Leaflet reports a group's markers first, one by one, and then the group, which has the key.
    const layerAdded = ({ layer }: { layer: L.Layer }) => {
        if (layer instanceof L.Marker) {
            const watched = pins.get(layer);
            if (watched) {
                setRing(layer, watched); // its element is a new one
            } else if (isQuestPin(layer) || ownPin(layer)) {
                // These are also added on their own, without a group that has the key.
                prepare(layer, undefined);
            }
        } else {
            const { key } = layer as L.Layer & { key?: string };
            if (key !== undefined) {
                prepareAll(layer, key);
            }
        }
    };
    const layerRemoved = ({ layer }: { layer: L.Layer }) => {
        if (layer === preview?.marker) {
            hidePreview();
        }
    };

    map.eachLayer((layer) => layerAdded({ layer }));
    map.on("layeradd", layerAdded);
    map.on("layerremove", layerRemoved);
    map.on("popupopen", popupOpened);
    map.on("popupclose", popupClosed);
    map.on(MOVES, hidePreview);

    return {
        refresh: () => {
            for (const reference of prepared) {
                if (!reference.deref()) {
                    prepared.delete(reference);
                }
            }
            map.eachLayer((layer) => {
                const watched = pins.get(layer as L.Marker);
                if (watched) {
                    setRing(layer as L.Marker, watched);
                }
            });
            if (preview) {
                showPreview(preview.marker);
            }
        },
        stop: () => {
            map.off("layeradd", layerAdded);
            map.off("layerremove", layerRemoved);
            map.off("popupopen", popupOpened);
            map.off("popupclose", popupClosed);
            map.off(MOVES, hidePreview);
            hidePreview();
            for (const reference of prepared) {
                const marker = reference.deref();
                const watched = marker && pins.get(marker);
                if (!watched) {
                    continue;
                }
                pins.delete(marker);
                marker.off("mouseover", pointedAt);
                marker.off("mouseout", hidePreview);
                marker.getElement()?.classList.remove(RING);
                watched.popup.off("contentupdate", contentUpdated);
                watched.host?.remove();
                if (watched.named && marker.getPopup() === watched.named) {
                    marker.closePopup();
                    marker.unbindPopup();
                }
            }
            prepared.clear();
            if (open) {
                open = null;
                options.onOpen(null);
            }
        },
    };
}
