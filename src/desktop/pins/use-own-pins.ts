import type L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector, useStore } from "react-redux";

import { baseMapKey } from "../quests/quest-maps";
import type { DesktopRootState } from "../store";
import { canSave, copyDraft, editDraft, newDraft, pinToSave } from "./draft";
import { floorOf, floorsOf, showFloor, shownFloor } from "./floors";
import { type OwnPinLayers, showOwnPins } from "./own-pin-layers";
import { askForSpot, showDraft } from "./pin-editor";
import { draftSet, pinDeleted, pinSaved } from "./pinsSlice";
import { toLatLng, toSpot } from "./shape-geometry";
import type { Draft, OwnPin, Spot } from "./types";

const NEW_RADIUS = 60; // px
const RADIUS_WITHOUT_MAP = 10; // m

// The map fills the screen alone there; the form and the list are beside it.
function outOfFullScreen(then: () => void) {
    if (document.fullscreenElement) {
        void document
            .exitFullscreen()
            .catch(() => {})
            .then(then);
    } else {
        then();
    }
}

export type OwnPinsControl = {
    pins: OwnPin[]; // of this map, its variants included
    draft: Draft | null;
    floors: string[]; // the map's, without its main one
    asking: boolean; // for the place of a new pin
    copying: string | null; // the name of the pin a copy of which is asked a place for
    ready: boolean; // the map is drawn
    ask: () => void;
    giveUp: () => void;
    goTo: (id: string) => void;
    edit: (id: string) => void;
    copy: (id: string) => void; // asks for the place of a copy
    change: (draft: Draft) => void;
    save: () => void;
    cancel: () => void;
    remove: () => void;
    newRadius: () => number; // of a circle just chosen, in meters
};

// Joins the player's pins in the store with the drawn map and the panel. `drawn` is a new object each time
// the page draws: everything on the map is then made anew, and the pin being edited waits in the store.
export function useOwnPins(drawn: { map: L.Map; mapKey: string } | null, mapKey: string): OwnPinsControl {
    const store = useStore<DesktopRootState>();
    const key = baseMapKey(mapKey);
    const all = useSelector((root: DesktopRootState) => root.pins.data);
    const pins = useMemo(() => all.filter((pin) => pin.map === key), [all, key]);
    const draft = useSelector((root: DesktopRootState) => root.pins.drafts[key] ?? null);
    const editedId = draft?.pin.id ?? null;
    const floors = floorsOf(mapKey);

    // Going to another map changes `mapKey` first, while the one before is still drawn.
    const ready = drawn?.mapKey === mapKey;
    // For the place of a new pin, or of a copy of the pin `copyOf`.
    const [asking, setAsking] = useState<{ copyOf: string | null } | null>(null);
    if (asking && !ready) setAsking(null);
    const copying = asking?.copyOf ? (pins.find((pin) => pin.id === asking.copyOf)?.name ?? null) : null;

    // What listeners of the map call may run before React has rendered the last change, so all of these
    // read the store.
    const newestDraft = useCallback(() => store.getState().pins.drafts[key] ?? null, [store, key]);
    const begin = useCallback(
        (next: Draft) => {
            setAsking(null);
            store.dispatch(draftSet({ map: key, draft: next }));
        },
        [store, key],
    );
    const change = useCallback(
        (next: Draft) => {
            // Not after the edit ended: that would begin it again.
            if (newestDraft()?.pin.id === next.pin.id) {
                store.dispatch(draftSet({ map: key, draft: next }));
            }
        },
        [store, key, newestDraft],
    );
    const cancel = useCallback(() => void store.dispatch(draftSet({ map: key, draft: null })), [store, key]);

    const shownRef = useRef<{ map: L.Map; layers: OwnPinLayers } | null>(null);
    const savedIntoRef = useRef(new Set<OwnPin["group"]>()); // rows to show once the map is drawn
    const edit = useCallback(
        (id: string) => {
            const start = () => {
                const pin = store.getState().pins.data.find((each) => each.id === id);
                if (!pin || newestDraft()) {
                    return; // what is being edited would be lost
                }
                const map = shownRef.current?.map;
                if (map && !map.getBounds().contains(toLatLng(pin.spot))) {
                    map.setView(toLatLng(pin.spot), map.getZoom(), { animate: false });
                }
                begin(editDraft(pin));
            };
            outOfFullScreen(start);
        },
        [store, newestDraft, begin],
    );
    const copy = useCallback(
        (id: string) => {
            shownRef.current?.map.closePopup();
            // The copy is placed with a click like a new pin, which is not made in full screen.
            outOfFullScreen(() => {
                if (shownRef.current && !newestDraft()) setAsking({ copyOf: id });
            });
        },
        [newestDraft],
    );

    useEffect(() => {
        if (!drawn || !ready) {
            return;
        }
        const layers = showOwnPins(drawn.map, { floors, onEdit: edit, onCopy: copy });
        shownRef.current = { map: drawn.map, layers };
        savedIntoRef.current.forEach(layers.showRow);
        savedIntoRef.current.clear();
        return () => {
            shownRef.current = null;
            layers.stop();
        };
    }, [drawn, ready, floors, edit, copy]);
    // Also whenever the effect above ran.
    useEffect(() => {
        shownRef.current?.layers.update(pins, editedId);
    }, [drawn, ready, floors, edit, copy, pins, editedId]);

    const editedFloor = draft && floorOf(draft.pin, floors);
    useEffect(() => {
        if (drawn && ready && editedId !== null) {
            showFloor(drawn.map, editedFloor);
        }
    }, [drawn, ready, editedId, editedFloor]);

    useEffect(() => {
        const start = newestDraft();
        if (!drawn || !ready || editedId === null || start?.pin.id !== editedId) {
            return;
        }
        const area = drawn.map.getContainer();
        area.classList.add("desktop-pin-editing");
        const editor = showDraft(drawn.map, start, { onChange: change, onCancel: cancel });
        // Straight from the store: a click on the map must find what was typed just before it.
        const stopListening = store.subscribe(() => {
            const next = newestDraft();
            if (next?.pin.id === editedId) {
                editor.update(next);
            }
        });
        return () => {
            stopListening();
            editor.stop();
            area.classList.remove("desktop-pin-editing");
        };
    }, [drawn, ready, editedId, store, newestDraft, change, cancel]);

    const makeAt = useCallback(
        (map: L.Map, spot: Spot) => begin(newDraft(crypto.randomUUID(), key, spot, shownFloor(map))),
        [begin, key],
    );
    const copyAt = useCallback(
        (map: L.Map, spot: Spot, id: string) => {
            const original = store.getState().pins.data.find((pin) => pin.id === id);
            // Deleted meanwhile: there is nothing to copy.
            if (original) begin(copyDraft(original, crypto.randomUUID(), spot, shownFloor(map)));
            else setAsking(null);
        },
        [store, begin],
    );

    useEffect(() => {
        if (!drawn || !ready) {
            return;
        }
        const { map } = drawn;
        const copyOf = asking?.copyOf ?? null;
        const onRightClick = ({ latlng }: L.MouseEvent) => {
            if (!document.fullscreenElement && !newestDraft()) {
                if (copyOf) copyAt(map, toSpot(latlng), copyOf);
                else makeAt(map, toSpot(latlng));
            }
        };
        map.on("contextmenu", onRightClick);
        return () => {
            map.off("contextmenu", onRightClick);
        };
    }, [drawn, ready, asking, newestDraft, makeAt, copyAt]);

    useEffect(() => {
        if (!drawn || !ready || !asking) {
            return;
        }
        const { map } = drawn;
        const { copyOf } = asking;
        const giveUp = () => setAsking(null);
        const place = (spot: Spot) => (copyOf ? copyAt(map, spot, copyOf) : makeAt(map, spot));
        const stopAsking = askForSpot(map, { onSpot: place, onGiveUp: giveUp });
        // Nor are pins made in full screen.
        document.addEventListener("fullscreenchange", giveUp);
        return () => {
            stopAsking();
            document.removeEventListener("fullscreenchange", giveUp);
        };
    }, [drawn, ready, asking, makeAt, copyAt]);

    return {
        pins,
        draft,
        floors,
        asking: asking !== null,
        copying,
        ready,
        ask: () => setAsking(ready && !newestDraft() ? { copyOf: null } : null),
        giveUp: () => setAsking(null),
        goTo: (id) => shownRef.current?.layers.goTo(id),
        edit,
        copy,
        change,
        save: () => {
            const done = newestDraft();
            if (done && canSave(done)) {
                const pin = pinToSave(done);
                store.dispatch(pinSaved(pin));
                if (shownRef.current) shownRef.current.layers.showRow(pin.group);
                else savedIntoRef.current.add(pin.group);
            }
        },
        cancel,
        remove: () => {
            const done = newestDraft();
            if (done) {
                store.dispatch(pinDeleted(done.pin.id));
            }
        },
        newRadius: () => {
            if (!drawn || !ready) {
                return RADIUS_WITHOUT_MAP;
            }
            const from = drawn.map.containerPointToLatLng([0, 0]);
            const to = drawn.map.containerPointToLatLng([NEW_RADIUS, 0]);
            const meters = Math.hypot(to.lat - from.lat, to.lng - from.lng);
            return Math.max(1, Math.round(meters * 10) / 10);
        },
    };
}
