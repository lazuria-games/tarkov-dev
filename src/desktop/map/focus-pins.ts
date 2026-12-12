import L from "leaflet";

import type { Pin } from "../quests/quest-pins";
import "./focus-pins.css";

const PANE = "focus-pins";
const IMAGES = { item: "quest_item.png", zone: "quest_objective.png" };

const latLng = (position: Pin["position"]): L.LatLngTuple => [position.z, position.x];

// Draws the pins on top of the map and moves the map to them. Returns a function that removes them.
export function showFocusPins(
    map: L.Map,
    pins: Pin[],
    options: {
        title: string;
        popup: (pin: Pin) => HTMLElement;
        onLevel?: (marker: L.Marker) => void; // shows the floor of a single pin
        onGone: () => void; // the player clicked the map or closed the popup
    },
): () => void {
    if (!map.getPane(PANE)) {
        // Above the player's arrow (652), below the popups (700).
        map.createPane(PANE).style.zIndex = "660";
    }

    const markers = pins.map((pin) =>
        L.marker(latLng(pin.position), {
            pane: PANE,
            icon: L.divIcon({
                className: "desktop-focus-pin",
                html: `<img src="${process.env.PUBLIC_URL}/maps/interactive/${IMAGES[pin.kind]}" alt="" />`,
                iconSize: [34, 34],
                popupAnchor: [0, -17],
            }),
            title: options.title,
            riseOnHover: true,
            zIndexOffset: 1000, // above the outlines, which share the pane
            // Like the page's own markers: `onLevel` reads them.
            position: pin.position,
            top: pin.top,
            bottom: pin.bottom,
        }).bindPopup(options.popup(pin)),
    );
    const outlines = pins.flatMap((pin) =>
        pin.outline
            ? [L.polygon(pin.outline.map(latLng), { pane: PANE, color: "#e5e200", weight: 1, interactive: false })]
            : [],
    );
    const layer = L.layerGroup([...outlines, ...markers]).addTo(map);

    const goToPins = () => {
        // The page may still be panning to the player. When that pan is stopped outside the map's
        // bounds, Leaflet starts another one back inside, which would outlive the move made here. So
        // the bounds are off meanwhile, and the map is already inside them when they come back.
        const bounds = map.options.maxBounds;
        map.setMaxBounds(null);
        map.stop();
        // A pan back inside that began while another was being stopped goes on even so: Leaflet has
        // lost hold of it. Left with an element of its own, it can't move the map any more.
        if (map._panAnim) {
            map._panAnim._el = document.createElement("div");
        }
        const closeZoom = (map.getMinZoom() + map.getMaxZoom()) / 2;
        if (pins.length === 1) {
            map.setView(latLng(pins[0].position), Math.max(map.getZoom(), closeZoom), { animate: false });
        } else {
            map.fitBounds(
                pins.map((pin) => latLng(pin.position)),
                // Pins of one building would otherwise fill the view with nothing to tell where it is.
                { animate: false, padding: [40, 40], maxZoom: closeZoom + 1 },
            );
        }
        if (bounds) {
            map.panInsideBounds(bounds, { animate: false });
            map.setMaxBounds(bounds);
        }
    };
    // Leaflet can't stop an animated zoom that has begun, like the page's own on a new map, and its
    // end would take the map away again.
    const goAgainAfterZoom = () => {
        if (map._animatingZoom) {
            map.once("zoomend", goToPins);
        }
    };
    goToPins();
    goAgainAfterZoom();
    // A zoom asked for just now only begins in the next frame.
    const frame = requestAnimationFrame(goAgainAfterZoom);

    if (markers.length === 1) {
        options.onLevel?.(markers[0]);
        markers[0].openPopup();
    }

    let over = false; // reported or removed
    const gone = () => {
        if (!over) {
            over = true;
            options.onGone();
        }
    };
    // Opening another pin's popup closes this one first, so look again once that is done.
    const popupClosed = () => {
        setTimeout(() => {
            if (!markers.some((marker) => marker.isPopupOpen())) {
                gone();
            }
        });
    };
    map.on("click", gone);
    for (const marker of markers) {
        marker.on("popupclose", popupClosed);
    }

    return () => {
        over = true;
        cancelAnimationFrame(frame);
        map.off("zoomend", goToPins);
        map.off("click", gone);
        layer.remove();
    };
}
