import { Snackbar } from "@mui/material";
import type L from "leaflet";
import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSelector, useStore } from "react-redux";

import Loading from "../../components/loading/index.jsx";
import useMapsData from "../../features/maps/index.js";
import useQuestsData from "../../features/quests/index.js";
import { objectivePins, type PinObjective } from "../quests/quest-pins";
import type { DesktopRootState } from "../store";
import { objectiveTicked, pinOverrideSet } from "../tracker/trackerSlice";
import { showFocusPins } from "./focus-pins";
import MapPanel from "./MapPanel";
import PinPhotos from "./PinPhotos";
import {
    addPopupControls,
    type PopupActions,
    type PopupObjective,
    type PopupQuest,
    questPopup,
    syncDoneBoxes,
} from "./pin-popup";
import "./map-panel.css";

const MapPage = React.lazy(() => import("../../pages/map/index.jsx"));

const MESSAGE_MS = 6000;

export type PinFocus = { objectiveId: string; token: string }; // a new token asks again, even for the same objective

type Props = {
    mapKey: string;
    focus: PinFocus | null;
    onShowPins: (mapKeys: string[], objectiveId: string) => void;
    onOpenQuest: (questId: string) => void;
};

type DrawnMap = { map: L.Map; mapKey: string; showLevelOf: (marker: L.Marker) => void };
type FocusQuest = PopupQuest & { objectives: (PinObjective & PopupObjective)[] };
type Done = { objectiveId: string; shownByHand: boolean };

// Takes a Leaflet map apart, but only after every effect of the page has cleaned up: they may still use it.
function freeLater(map: L.Map) {
    setTimeout(() => {
        // Or the end of a zoom or a pan under way would look for what is gone.
        map._animatingZoom = false;
        map._panAnim?.off();
        map.remove();
    });
}

export default function MapTab({ mapKey, focus, onShowPins, onOpenQuest }: Props) {
    const store = useStore<DesktopRootState>();
    const quests = (useQuestsData() as { data: FocusQuest[] }).data;
    const maps = (useMapsData() as { data: { id: string; normalizedName: string }[] }).data;
    const ticked = useSelector((root: DesktopRootState) => root.tracker.data.ticked);
    const panelOpen = useSelector((root: DesktopRootState) => root.views.data.map.panelOpen);
    const [drawn, setDrawn] = useState<DrawnMap | null>(null);

    // What "Undo" takes back. Once the tick is gone, whoever took it, the message is no longer true.
    const [done, setDone] = useState<Done | null>(null);
    if (done && !ticked.includes(done.objectiveId)) setDone(null);

    // Takes the pins being looked at off the map.
    const removePinsRef = useRef<(() => void) | null>(null);
    const leavePins = useCallback(() => {
        removePinsRef.current?.();
        removePinsRef.current = null;
    }, []);

    // The page never frees its Leaflet map, and each one keeps thousands of elements. In a ref: the state
    // above may never be set when the tab closes right after a map was drawn.
    const mapRef = useRef<L.Map | null>(null);
    useEffect(
        () => () => {
            if (mapRef.current) freeLater(mapRef.current);
            mapRef.current = null;
        },
        [],
    );

    const onOpenQuestRef = useRef(onOpenQuest);
    useEffect(() => {
        onOpenQuestRef.current = onOpenQuest;
    }, [onOpenQuest]);

    // Both made once: the page draws everything again when `companion` changes, and popups keep the
    // actions they were built with. So they read the store and the callback when they run.
    const [actions] = useState<PopupActions>(() => ({
        isTicked: (objectiveId) => store.getState().tracker.data.ticked.includes(objectiveId),
        onTick: (_quest, objectiveId, isDone) => {
            const shownByHand = store.getState().tracker.data.pinOverrides[objectiveId] === "shown";
            store.dispatch(objectiveTicked({ objectiveId, ticked: isDone }));
            if (!isDone) {
                return;
            }
            if (shownByHand) {
                // That choice shows even a ticked pin.
                store.dispatch(pinOverrideSet({ id: objectiveId, value: null }));
            }
            leavePins();
            setDone({ objectiveId, shownByHand });
        },
        onOpenQuest: (questId) => onOpenQuestRef.current(questId),
    }));
    const [companion] = useState(() => ({
        onMapDrawn: (map: L.Map, drawnKey: string, showLevelOf: DrawnMap["showLevelOf"]) => {
            if (mapRef.current && mapRef.current !== map) freeLater(mapRef.current);
            mapRef.current = map;
            setDrawn({ map, mapKey: drawnKey, showLevelOf });
        },
        decoratePopup: (content: HTMLElement, link: HTMLAnchorElement, quest: PopupQuest, objective: PopupObjective) =>
            addPopupControls(content, link, quest, objective, actions),
    }));

    const undo = ({ objectiveId, shownByHand }: Done) => {
        store.dispatch(objectiveTicked({ objectiveId, ticked: false }));
        if (shownByHand) {
            store.dispatch(pinOverrideSet({ id: objectiveId, value: "shown" }));
        }
    };

    useEffect(() => {
        drawn?.map.invalidateSize({ animate: false });
    }, [drawn, panelOpen]);

    // The page builds its popups before they open, so their boxes may show an old tick.
    useEffect(() => {
        if (!drawn) {
            return;
        }
        const { map } = drawn;
        const sync = () => syncDoneBoxes(map.getContainer(), actions.isTicked);
        sync();
        map.on("popupopen", sync);
        return () => {
            map.off("popupopen", sync);
        };
    }, [drawn, ticked, actions]);

    const token = focus?.token;
    useEffect(() => leavePins, [token, mapKey, leavePins]);

    // Waits for the map, the quests and the maps. The page's effects run before this one, so its own
    // moves on a new map (all of it, then the player) come first and this one wins.
    const lastTokenRef = useRef<string | null>(null);
    useEffect(() => {
        if (!focus || focus.token === lastTokenRef.current) {
            return;
        }
        if (drawn?.mapKey !== mapKey || quests.length === 0 || maps.length === 0) {
            return;
        }
        lastTokenRef.current = focus.token;
        const mapId = maps.find((map) => map.normalizedName === mapKey)?.id;
        const quest = quests.find((q) => q.objectives.some((o) => o.id === focus.objectiveId));
        const objective = quest?.objectives.find((o) => o.id === focus.objectiveId);
        if (mapId === undefined || !quest || !objective) {
            return;
        }
        const pins = objectivePins(objective, mapId);
        if (pins.length > 0) {
            removePinsRef.current = showFocusPins(drawn.map, pins, {
                title: quest.name,
                popup: (pin) => questPopup(quest, objective, pin.kind, actions),
                onLevel: drawn.showLevelOf,
                onGone: leavePins,
            });
        }
    }, [focus, drawn, mapKey, quests, maps, actions, leavePins]);

    return (
        <div className="desktop-map">
            {/* Its effects run before the ones above, so the pins gone to are watched from the start. */}
            {drawn && <PinPhotos map={drawn.map} mapKey={mapKey} />}
            <MapPanel
                mapKey={mapKey}
                layers={drawn?.map.layerControl.getContainer() ?? null}
                onShowPins={(objectiveId) => onShowPins([mapKey], objectiveId)}
            />
            <div className="desktop-map-area">
                <Suspense fallback={<Loading />}>
                    <MapPage companion={companion} />
                </Suspense>
                {done && (
                    <Snackbar
                        key={done.objectiveId} // a second tick starts the time again
                        open
                        className="desktop-map-message"
                        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
                        autoHideDuration={MESSAGE_MS}
                        // The player is back in the game by then: the time must run there too.
                        disableWindowBlurListener
                        onClose={(_event, reason) => {
                            if (reason !== "clickaway") setDone(null);
                        }}
                        message="Marked as done"
                        action={
                            <button type="button" className="desktop-map-undo" onClick={() => undo(done)}>
                                Undo
                            </button>
                        }
                    />
                )}
            </div>
        </div>
    );
}
