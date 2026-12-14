import L from "leaflet";

// Moves the map to one spot, or so that several are all in view. Returns a function that gives up what is
// left of the move.
export function goToSpots(map: L.Map, spots: L.LatLngTuple[]): () => void {
    const move = () => {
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
        if (spots.length === 1) {
            map.setView(spots[0], Math.max(map.getZoom(), closeZoom), { animate: false });
        } else {
            // Pins of one building would otherwise fill the view with nothing to tell where it is.
            map.fitBounds(spots, { animate: false, padding: [40, 40], maxZoom: closeZoom + 1 });
        }
        if (bounds) {
            map.panInsideBounds(bounds, { animate: false });
            map.setMaxBounds(bounds);
        }
    };
    // Leaflet can't stop an animated zoom that has begun, like the page's own on a new map, and its
    // end would take the map away again.
    const moveAgainAfterZoom = () => {
        if (map._animatingZoom) {
            map.once("zoomend", move);
        }
    };
    move();
    moveAgainAfterZoom();
    // A zoom asked for just now only begins in the next frame.
    const frame = requestAnimationFrame(moveAgainAfterZoom);

    return () => {
        cancelAnimationFrame(frame);
        map.off("zoomend", move);
    };
}
