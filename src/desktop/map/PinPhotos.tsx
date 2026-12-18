import type L from "leaflet";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { shallowEqual, useSelector, useStore } from "react-redux";

import { pinPhotos, selectPhotosByPlace } from "../notebook/places";
import PhotoStrip from "../photos/PhotoStrip";
import type { DesktopRootState } from "../store";
import { type OpenPin, watchPins } from "./pin-photos";

const stop = (event: Event) => event.stopPropagation();

// Keys and clicks in the strip stay in it. Leaflet stops the wheel and the mouse's other events in a
// popup by itself, but not these: it pans on arrows and closes the popup on Esc, and it looks at where
// a click came from only after React rendered, when a photo just removed is no longer in the popup.
function keepFromMap(map: L.Map, host: HTMLElement): () => void {
    const area = map.getContainer();
    // Selecting text of the field past the popup's edge ends in a click on what the two ends have in
    // common: the map.
    let pressedInStrip = false;
    const pressed = (event: Event) => {
        pressedInStrip = host.contains(event.target as Node);
    };
    const clicked = (event: Event) => {
        if (pressedInStrip && !host.contains(event.target as Node)) {
            event.stopPropagation();
        }
        pressedInStrip = false;
    };
    host.addEventListener("keydown", stop);
    host.addEventListener("click", stop);
    area.addEventListener("mousedown", pressed, true);
    area.addEventListener("click", clicked, true);
    return () => {
        host.removeEventListener("keydown", stop);
        host.removeEventListener("click", stop);
        area.removeEventListener("mousedown", pressed, true);
        area.removeEventListener("click", clicked, true);
    };
}

// The strip inside the popup of one pin.
function PopupStrip({ map, open }: { map: L.Map; open: OpenPin }) {
    const { host, pin } = open;
    const photos = useSelector(
        (root: DesktopRootState) => pinPhotos(selectPhotosByPlace(root), pin.place),
        shallowEqual, // a new array each time
    );

    useEffect(() => keepFromMap(map, host), [map, host]);

    // Leaflet placed the popup before the strip was in it. Only once per opening: it takes the focus
    // out of the field and pans the map. The popup stands on its tip, so it grows upwards by itself.
    useLayoutEffect(() => open.popup.update(), [open]);

    return createPortal(
        <div className="desktop-pin-strip">
            <PhotoStrip place={pin.place} placeName={pin.name} photos={photos} />
        </div>,
        host,
    );
}

// Photos on every pin of the map: the strip in the open popup, and through `watchPins` the rings and
// the photo beside a pin.
export default function PinPhotos({ map, mapKey }: { map: L.Map; mapKey: string }) {
    const store = useStore<DesktopRootState>();
    const photosByPlace = useSelector(selectPhotosByPlace);
    const [open, setOpen] = useState<OpenPin | null>(null);

    // The page draws the pins of another map in the effects of the render that changed the key, and
    // layout effects come before those.
    const mapKeyRef = useRef(mapKey);
    useLayoutEffect(() => {
        mapKeyRef.current = mapKey;
    }, [mapKey]);

    const watchRef = useRef<ReturnType<typeof watchPins> | null>(null);
    // Before the effect that starts watching, which looks at every pin anyway.
    useEffect(() => {
        watchRef.current?.refresh();
    }, [photosByPlace]);
    useEffect(() => {
        const watch = watchPins(map, {
            mapKey: () => mapKeyRef.current,
            photosOf: (place) => pinPhotos(selectPhotosByPlace(store.getState()), place),
            onOpen: setOpen,
        });
        watchRef.current = watch;
        return () => {
            watchRef.current = null;
            watch.stop();
        };
    }, [map, store]);

    // The key: an open field or an error must not pass to the next pin.
    return open && <PopupStrip key={JSON.stringify(open.pin.place)} map={map} open={open} />;
}
