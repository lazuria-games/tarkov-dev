import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import useMapsData from "../../features/maps/index.js";
import useQuestsData from "../../features/quests/index.js";
import { dataState, type FetchStatus } from "../fir/data-state";
import MyPins from "../pins/MyPins";
import PinForm from "../pins/PinForm";
import type { OwnPinsControl } from "../pins/use-own-pins";
import { mapIndex } from "../quests/quest-maps";
import Section from "../shell/Section";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { pinOverridesSet } from "../tracker/trackerSlice";
import { mapViewChanged } from "../views/viewsSlice";
import LayersHost from "./LayersHost";
import { eyeChanges, mapQuestList, type PanelSourceQuest, type PinChange } from "./map-quests";
import PanelQuest from "./PanelQuest";
import "./map-panel.css";

type Props = {
    mapKey: string; // the shown map, a variant included
    layers: HTMLElement | null; // the layer control's element
    ownPins: OwnPinsControl;
    onShowPins: (objectiveId: string) => void;
};

const toggled = (keys: string[], key: string) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]);

export default function MapPanel({ mapKey, layers, ownPins, onShowPins }: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests, status: questsStatus } = useQuestsData() as {
        data: PanelSourceQuest[];
        status: FetchStatus;
    };
    const { data: maps, status: mapsStatus } = useMapsData() as {
        data: { id: string; name: string; normalizedName: string }[];
        status: FetchStatus;
    };
    const { statuses, shownObjectiveIds } = useSelector(selectTrackerView);
    const data = useSelector((root: DesktopRootState) => root.tracker.data);
    const { panelOpen, collapsed } = useSelector((root: DesktopRootState) => root.views.data.map);
    // Kept here, so the open rows also survive closing the section or the panel.
    const [openQuests, setOpenQuests] = useState<string[]>([]);

    // Without the maps there is no telling which quests belong here, so both are needed.
    const state = dataState([
        { status: questsStatus, hasData: quests.length > 0 },
        { status: mapsStatus, hasData: maps.length > 0 },
    ]);
    const mapLookup = useMemo(() => mapIndex(maps), [maps]);
    // Undefined for a drawn map that the API doesn't list: such a map has no quests.
    const mapId = maps.find((map) => map.normalizedName === mapKey)?.id;
    const listed = useMemo(
        () =>
            mapId === undefined
                ? []
                : mapQuestList(quests, { mapId, maps: mapLookup, statuses, data, shownObjectiveIds }),
        [quests, mapId, mapLookup, statuses, data, shownObjectiveIds],
    );
    const showAll = useMemo(() => eyeChanges(quests, listed, true, data), [quests, listed, data]);
    const hideAll = useMemo(() => eyeChanges(quests, listed, false, data), [quests, listed, data]);

    const allButton = (text: string, changes: PinChange[]) => (
        <button
            type="button"
            className="desktop-panel-all"
            disabled={changes.length === 0}
            onClick={() => dispatch(pinOverridesSet(changes))}
        >
            {text}
        </button>
    );
    const sectionProps = (key: string) => ({
        collapsed: collapsed.includes(key),
        onToggle: () => dispatch(mapViewChanged({ collapsed: toggled(collapsed, key) })),
    });

    // The form and the rest share the element that scrolls. Back from the form, the player goes on where
    // they were.
    const panelRef = useRef<HTMLElement>(null);
    const scrolledRef = useRef(0);
    const editing = ownPins.draft !== null;
    useLayoutEffect(() => {
        if (panelRef.current) {
            panelRef.current.scrollTop = editing ? 0 : scrolledRef.current;
        }
    }, [editing]);

    // The pin being edited has the panel for itself, whatever the player chose about it.
    if (ownPins.draft) {
        return (
            <aside ref={panelRef} className="desktop-panel" aria-label="Map panel">
                <PinForm
                    draft={ownPins.draft}
                    floors={ownPins.floors}
                    newRadius={ownPins.newRadius}
                    onChange={ownPins.change}
                    onSave={ownPins.save}
                    onCancel={ownPins.cancel}
                    onDelete={ownPins.remove}
                />
            </aside>
        );
    }

    return (
        <aside
            ref={panelRef}
            className={`desktop-panel${panelOpen ? "" : " desktop-panel-closed"}`}
            aria-label="Map panel"
            onScroll={(event) => {
                scrolledRef.current = event.currentTarget.scrollTop;
            }}
        >
            <button
                type="button"
                className="desktop-panel-icon"
                aria-label={panelOpen ? "Hide panel" : "Show panel"}
                onClick={() => dispatch(mapViewChanged({ panelOpen: !panelOpen }))}
            >
                {panelOpen ? "\u00AB" : "\u00BB"}
            </button>
            {panelOpen && (
                <>
                    <Section
                        // A raw key like "night-factory" would read badly, so the name is left out until it is known.
                        title={
                            mapLookup.get(mapId ?? "")?.name
                                ? `Quests on ${mapLookup.get(mapId ?? "")?.name}`
                                : "Quests"
                        }
                        count={state === "ready" ? String(listed.length) : ""}
                        {...sectionProps("quests")}
                    >
                        {state === "loading" && <div className="desktop-panel-note">Loading quests…</div>}
                        {state === "failed" && <div className="desktop-panel-note">Could not load quests.</div>}
                        {state === "ready" && listed.length === 0 && (
                            <div className="desktop-panel-note">No active quests on this map.</div>
                        )}
                        {state === "ready" && listed.length > 0 && (
                            <>
                                <div className="desktop-panel-alls">
                                    {allButton("Show all", showAll)}
                                    {allButton("Hide all", hideAll)}
                                </div>
                                {listed.map((quest) => (
                                    <PanelQuest
                                        key={quest.id}
                                        quest={quest}
                                        open={openQuests.includes(quest.id)}
                                        onToggle={() => setOpenQuests((ids) => toggled(ids, quest.id))}
                                        onEye={() =>
                                            dispatch(
                                                pinOverridesSet(
                                                    eyeChanges(quests, [quest], quest.pins !== "shown", data),
                                                ),
                                            )
                                        }
                                        onShowPins={onShowPins}
                                    />
                                ))}
                            </>
                        )}
                    </Section>
                    <Section title="My pins" count={String(ownPins.pins.length)} {...sectionProps("pins")}>
                        <MyPins
                            pins={ownPins.pins}
                            asking={ownPins.asking}
                            copying={ownPins.copying}
                            canMake={ownPins.ready}
                            onNew={ownPins.ask}
                            onGiveUp={ownPins.giveUp}
                            onGoTo={ownPins.goTo}
                            onEdit={ownPins.edit}
                            onCopy={ownPins.copy}
                        />
                    </Section>
                    <Section title="Layers" count="" {...sectionProps("layers")}>
                        {layers && <LayersHost element={layers} />}
                    </Section>
                </>
            )}
        </aside>
    );
}
