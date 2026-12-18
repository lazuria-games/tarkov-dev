import React, { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { useDispatch, useSelector, useStore } from "react-redux";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";

import Loading from "../../components/loading/index.jsx";
import { useMapImagesSortedArray } from "../../features/maps/index.js";
import useQuestsData from "../../features/quests/index.js";
import useTradersData from "../../features/traders/index.js";
import WindowFocusHandler from "../../modules/window-focus-handler.mjs";
import { desktopReducer, initialDesktopState } from "../desktop-state";
import { readQuestHistory } from "../game-files/log-history";
import { LogFollower } from "../game-files/log-follower";
import {
    cleanPhotos,
    defaultScreenshotsDir,
    exportProgress,
    listDir,
    listFiles,
    readAppended,
    setReadRoots,
} from "../game-files/tauri-bridge";
import type { GameEvent, QuestEvent } from "../game-files/types";
import { firLoaded, hideoutImported } from "../fir/firSlice";
import {
    type DesktopSettings,
    exportFileName,
    loadPersisted,
    ProgressFileError,
    serializePersisted,
} from "../persistence";
import { graphViewChanged, viewsLoaded } from "../views/viewsSlice";
import { notebookLoaded, photosAllowed } from "../notebook/notebookSlice";
import { byAddedAt } from "../notebook/places";
import PhotoMessages from "../photos/PhotoMessages";
import PinMessages from "../pins/PinMessages";
import { pinsLoaded } from "../pins/pinsSlice";
import { ScreenshotFollower } from "../position/screenshot-follower";
import type { ScreenshotFile } from "../position/types";
import { usePlayerPosition } from "../position/use-player-position";
import { targetMapKey } from "../quests/quest-pins";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { factionSet, logEventsReceived, pinsComputed, progressImported, trackerLoaded } from "../tracker/trackerSlice";
import type { Faction } from "../tracker/types";
import { errorMessage, sentence } from "./error-text";
import LostPhotos from "./LostPhotos";
import { bringInPhotos, type PickedProgress } from "./progress-transfer";
import ProgressSaver from "./ProgressSaver";
import SettingsDialog from "./SettingsDialog";
import StatusStrip from "./StatusStrip";
import TabError from "./TabError";
import { useBarHeight } from "./use-bar-height";
import { useFollowRaid } from "./use-follow-raid";
import "./desktop.css";

const MapTab = React.lazy(() => import("../map/MapTab"));
const QuestsPage = React.lazy(() => import("../quests/QuestsPage"));
const FirPage = React.lazy(() => import("../fir/FirPage"));

const FALLBACK_MAP = "customs";

type MapImage = { key: string; name: string; projection?: string };

// One constant, so renders without files don't look like a new list.
const NO_FILES: ScreenshotFile[] = [];

const isQuestEvent = (event: GameEvent): event is QuestEvent =>
    event.type === "questAccepted" || event.type === "questTurnedIn";

// What to tell the player when progress.json could not be used, by cause.
function loadErrorText(error: unknown): string {
    if (error instanceof ProgressFileError) {
        if (error.kind === "newer") {
            return "progress.json was made by a newer version of the app. Update the app; nothing will be saved until then.";
        }
        return (
            `Could not use progress.json: ${sentence(error.message)} Nothing will be saved until this is fixed. ` +
            "The previous copy may be in progress.json.bak in the app's data folder."
        );
    }
    return `progress.json could not be read: ${sentence(errorMessage(error))} Nothing will be saved. Try restarting the app.`;
}

// A text left in the router's state by the callbacks below. The state can be anything, or nothing.
function stateText(state: unknown, field: "focusObjective" | "fromMap" | "fromFir"): string | undefined {
    const value = (state as Record<string, unknown> | null | undefined)?.[field];
    return typeof value === "string" ? value : undefined;
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

export default function DesktopApp() {
    const [state, dispatch] = useReducer(desktopReducer, initialDesktopState);
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    // False when progress.json could not be read: then nothing is saved over it.
    const [canSave, setCanSave] = useState(false);
    // Why progress.json could not be used. Kept apart from the log status, which the log
    // follower keeps replacing, so the player cannot miss that nothing is being saved.
    const [loadError, setLoadError] = useState<string | null>(null);
    // A failed save, until a later save works. A load error always wins and never clears.
    const [saveError, setSaveError] = useState<string | null>(null);
    const banner = loadError ?? saveError;
    const topRef = useRef<HTMLDivElement>(null);
    useBarHeight(topRef);
    const reduxDispatch = useDispatch<DesktopDispatch>();
    // For what the app needs only now and then: reading it while rendering would render the whole
    // app on every change of it.
    const store = useStore<DesktopRootState>();
    const tracker = useSelector((root: DesktopRootState) => root.tracker);
    const view = useSelector(selectTrackerView);
    const photosCleaned = useSelector((root: DesktopRootState) => root.notebook.canAddPhotos);
    // Loads quests even while the map page isn't open; the tracker needs them. The quests
    // selector takes trader names from the traders data, which the map page doesn't load.
    useQuestsData();
    useTradersData();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const maps = (useMapImagesSortedArray() as MapImage[]).filter((map) => map.projection === "interactive");

    const mapName = useCallback((mapKey: string) => maps.find((map) => map.key === mapKey)?.name ?? mapKey, [maps]);
    const currentMap = /^\/map\/([^/]+)/.exec(location.pathname)?.[1] ?? "";
    // The Map tab goes back to the map last shown.
    const lastMapRef = useRef(FALLBACK_MAP);
    if (currentMap) {
        lastMapRef.current = currentMap;
    }
    const onMap = location.pathname.startsWith("/map/");
    const onQuests = location.pathname === "/quests";
    const onFir = location.pathname === "/fir";

    // Going from a quest to its pins and back. Every navigation has a key of its own, so asking for
    // the same objective again is a new request.
    const focusObjective = stateText(location.state, "focusObjective");
    const focus = useMemo(
        () => (focusObjective === undefined ? null : { objectiveId: focusObjective, token: location.key }),
        [focusObjective, location.key],
    );
    // navigate changes on every route change; these callbacks must not, or every quest row would render.
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const showPins = useCallback((mapKeys: string[], objectiveId: string) => {
        void navigateRef.current(`/map/${targetMapKey(mapKeys, lastMapRef.current)}`, {
            state: { focusObjective: objectiveId },
        });
    }, []);
    const openQuest = useCallback((questId: string) => {
        void navigateRef.current("/quests", { state: { fromMap: questId } });
    }, []);
    // From the FIR page the quest is shown in the graph, so the graph opens.
    const openQuestFromFir = useCallback(
        (questId: string) => {
            reduxDispatch(graphViewChanged({ open: true }));
            void navigateRef.current("/quests", { state: { fromFir: questId } });
        },
        [reduxDispatch],
    );

    useEffect(() => {
        let cancelled = false;
        // Cleaning deletes the photos progress.json doesn't list, and a new photo is listed there only
        // after the next save. So photos wait for the cleaning, and once they are allowed (the
        // effect can run again in development) nothing is cleaned any more.
        const allowPhotos = () => {
            if (store.getState().notebook.canAddPhotos) {
                return;
            }
            cleanPhotos()
                .catch((error) => console.error("Old photo files could not be deleted:", error))
                .finally(() => !cancelled && reduxDispatch(photosAllowed()));
        };
        loadPersisted()
            .then((file) => {
                if (!cancelled) {
                    dispatch({ type: "settingsLoaded", settings: file.settings });
                    reduxDispatch(trackerLoaded(file.tracker));
                    reduxDispatch(firLoaded(file.fir));
                    reduxDispatch(viewsLoaded(file.views));
                    reduxDispatch(notebookLoaded({ notes: file.notes, photos: file.photos }));
                    reduxDispatch(pinsLoaded(file.pins));
                    setCanSave(true);
                    allowPhotos();
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setLoadError(loadErrorText(error));
                }
            })
            .finally(() => !cancelled && setSettingsLoaded(true));
        return () => {
            cancelled = true;
        };
    }, [reduxDispatch, store]);

    // The game's own screenshots folder. Null until asked; `dir` is "" when it can't be told.
    const [defaultShots, setDefaultShots] = useState<{ dir: string; error?: string } | null>(null);
    useEffect(() => {
        let cancelled = false;
        defaultScreenshotsDir()
            .then((dir) => !cancelled && setDefaultShots({ dir }))
            .catch((error) => !cancelled && setDefaultShots({ dir: "", error: String(error) }));
        return () => {
            cancelled = true;
        };
    }, []);

    // The listing keeps the folder it came from: after a folder change the old one is ignored.
    const [listing, setListing] = useState<{ dir: string; files: ScreenshotFile[] } | null>(null);

    // (Re)start following the logs and the screenshots whenever one of the folders changes.
    const logsDir = state.settings.logsDir;
    const screenshotsDir = state.settings.screenshotsDir ?? defaultShots?.dir ?? "";
    const defaultShotsKnown = defaultShots !== null;
    const defaultShotsError = defaultShots?.error;
    useEffect(() => {
        if (!settingsLoaded || !defaultShotsKnown) {
            return;
        }
        let cancelled = false;
        let follower: LogFollower | null = null;
        let screenshotFollower: ScreenshotFollower | null = null;
        if (!screenshotsDir) {
            // The logs are followed all the same.
            dispatch({ type: "screenshotStatus", status: { state: "error", message: defaultShotsError } });
        }
        // Each call replaces the previous roots, so both folders go in one.
        setReadRoots(screenshotsDir ? [logsDir, screenshotsDir] : [logsDir])
            .then(() => {
                if (cancelled) {
                    return;
                }
                const deps = { listDir, readAppended };
                // Rebuild quest history from every session; duplicates are dropped by the slice.
                readQuestHistory(deps, logsDir)
                    .then((events) => !cancelled && reduxDispatch(logEventsReceived(events)))
                    .catch((error) =>
                        dispatch({ type: "logStatus", status: { state: "error", message: String(error) } }),
                    );
                follower = new LogFollower(
                    deps,
                    logsDir,
                    (events) => {
                        dispatch({ type: "raidEvents", events });
                        const questEvents = events.filter(isQuestEvent);
                        if (questEvents.length > 0) {
                            reduxDispatch(logEventsReceived(questEvents));
                        }
                    },
                    (status) => dispatch({ type: "logStatus", status }),
                );
                follower.start();
                if (screenshotsDir) {
                    screenshotFollower = new ScreenshotFollower(
                        listFiles,
                        screenshotsDir,
                        (files) => setListing({ dir: screenshotsDir, files }),
                        (status) => dispatch({ type: "screenshotStatus", status }),
                    );
                    screenshotFollower.start();
                }
            })
            .catch((error) => dispatch({ type: "logStatus", status: { state: "error", message: String(error) } }));
        return () => {
            cancelled = true;
            follower?.stop();
            screenshotFollower?.stop();
        };
    }, [settingsLoaded, defaultShotsKnown, defaultShotsError, logsDir, screenshotsDir, reduxDispatch]);

    // The fork's quests selector reads the pinned objectives from the tracker slice.
    useEffect(() => {
        if (!sameIds(view.shownObjectiveIds, tracker.shownObjectiveIds)) {
            reduxDispatch(pinsComputed(view.shownObjectiveIds));
        }
    }, [view.shownObjectiveIds, tracker.shownObjectiveIds, reduxDispatch]);

    const questCounts = useMemo(() => {
        let accepted = 0;
        for (const status of view.statuses.values()) {
            if (status.state === "accepted" || status.state === "readyToTurnIn") {
                accepted++;
            }
        }
        return { accepted, unknownEvents: view.unknownEventCount };
    }, [view]);

    // A new raid on a known map moves the app to that map; the user may then look elsewhere.
    const raid = state.raid;
    useFollowRaid(raid);
    const screenshotFiles = listing && listing.dir === screenshotsDir ? listing.files : NO_FILES;
    const screenshotInfo = usePlayerPosition(raid, state.lastUnknownMap, screenshotFiles);

    const saveSettings = (next: DesktopSettings, faction: Faction) => {
        setSettingsOpen(false);
        dispatch({ type: "logsDirChanged", settings: next });
        reduxDispatch(factionSet(faction));
    };

    // The ids of the photos and own pins the last export lists. While it replaces, the dialog starts
    // no other one.
    const exportedRef = useRef<Set<string>>(new Set());

    const exportCurrent = async () => {
        const { tracker, fir, views, notebook, pins } = store.getState();
        const { notes, photos } = notebook.data;
        const contents = serializePersisted({
            settings: state.settings,
            tracker: tracker.data,
            fir: fir.data,
            views: views.data,
            notes,
            photos,
            pins: pins.data,
        });
        exportedRef.current = new Set([...photos, ...pins.data].map(({ id }) => id));
        const withFiles = photos.filter((photo) => !photo.onlineOnly).map((photo) => photo.id);
        return exportProgress(exportFileName(new Date()), contents, withFiles);
    };

    const currentProgress = () => {
        const { tracker, fir, notebook, pins } = store.getState();
        return { tracker: tracker.data, fir: fir.data, ...notebook.data, pins: pins.data };
    };

    // The dialog stays open afterwards to say where the backup went. The photos come first: when they
    // can't all be brought in, nothing here changes.
    const replaceProgress = async ({ file, archive }: PickedProgress) => {
        if (archive) {
            await bringInPhotos();
        }
        // A photo or a pin can still arrive after the backup, from a slow address or by Undo. It would
        // be nowhere.
        const known = new Set([...exportedRef.current, ...[...file.photos, ...file.pins].map(({ id }) => id)]);
        const { notebook, pins } = store.getState();
        const isNew = ({ id }: { id: string }) => !known.has(id);
        const photos = [...file.photos, ...notebook.data.photos.filter(isNew)].sort(byAddedAt);
        dispatch({ type: "logsDirChanged", settings: file.settings });
        reduxDispatch(trackerLoaded(file.tracker));
        reduxDispatch(firLoaded(file.fir));
        reduxDispatch(viewsLoaded(file.views));
        reduxDispatch(notebookLoaded({ notes: file.notes, photos }));
        reduxDispatch(pinsLoaded([...file.pins, ...pins.data.filter(isNew)]));
    };

    return (
        <>
            <WindowFocusHandler />
            <ProgressSaver
                canSave={canSave}
                settings={state.settings}
                onSaved={() => setSaveError(null)}
                onFailed={(error) => setSaveError(`Progress not saved: ${errorMessage(error)}`)}
            />
            <div ref={topRef} className="desktop-top navigation">
                <div className="desktop-bar">
                    <button
                        type="button"
                        className={`desktop-tab${onMap ? " desktop-tab-active" : ""}`}
                        onClick={() => navigate(`/map/${lastMapRef.current}`)}
                    >
                        Map
                    </button>
                    <button
                        type="button"
                        className={`desktop-tab${onQuests ? " desktop-tab-active" : ""}`}
                        onClick={() => navigate("/quests")}
                    >
                        Quests
                    </button>
                    <button
                        type="button"
                        className={`desktop-tab${onFir ? " desktop-tab-active" : ""}`}
                        onClick={() => navigate("/fir")}
                    >
                        FIR items
                    </button>
                    <select
                        className="desktop-map-select"
                        hidden={!onMap}
                        aria-label="Map"
                        value={currentMap}
                        onChange={(event) => navigate(`/map/${event.target.value}`)}
                    >
                        {maps.map((map) => (
                            <option key={map.key} value={map.key}>
                                {map.name}
                            </option>
                        ))}
                    </select>
                    <StatusStrip state={state} mapName={mapName} quests={questCounts} screenshots={screenshotInfo} />
                    <button type="button" className="desktop-settings-button" onClick={() => setSettingsOpen(true)}>
                        ⚙ Settings
                    </button>
                </div>
                {banner && (
                    <div className="desktop-banner" role="alert">
                        {banner}
                    </div>
                )}
            </div>
            {/* A page that fails must not take the log following and the saving here down with it. */}
            <ErrorBoundary FallbackComponent={TabError} resetKeys={[location.pathname]}>
                <Routes>
                    <Route
                        path="/map/:currentMap"
                        element={
                            <Suspense fallback={<Loading />}>
                                <MapTab
                                    mapKey={currentMap}
                                    focus={focus}
                                    onShowPins={showPins}
                                    onOpenQuest={openQuest}
                                />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/quests"
                        element={
                            <Suspense fallback={<Loading />}>
                                <QuestsPage
                                    fromMap={stateText(location.state, "fromMap")}
                                    fromFir={stateText(location.state, "fromFir")}
                                    onShowPins={showPins}
                                />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/fir"
                        element={
                            <Suspense fallback={<Loading />}>
                                <FirPage onOpenQuest={openQuestFromFir} />
                            </Suspense>
                        }
                    />
                    {/* Also catches the links in the map's other popups, which have no page in the app. */}
                    <Route path="*" element={<Navigate to={`/map/${raid?.mapKey ?? FALLBACK_MAP}`} replace />} />
                </Routes>
            </ErrorBoundary>
            {/* Out here, so that Undo stays when the tab changes. */}
            <PhotoMessages />
            <PinMessages />
            {settingsOpen && (
                <SettingsDialog
                    open
                    settings={state.settings}
                    defaultScreenshotsDir={defaultShots?.dir ?? ""}
                    faction={tracker.data.faction}
                    current={currentProgress}
                    subscribe={store.subscribe}
                    canSave={canSave}
                    // No cleaning runs when progress.json could not be read.
                    canReplace={settingsLoaded && (photosCleaned || !canSave)}
                    onClose={() => setSettingsOpen(false)}
                    onSave={saveSettings}
                    onImport={(progress) => reduxDispatch(progressImported(progress))}
                    onImportHideout={(progress) => reduxDispatch(hideoutImported(progress))}
                    onExport={exportCurrent}
                    onReplaceProgress={replaceProgress}
                >
                    <LostPhotos />
                </SettingsDialog>
            )}
        </>
    );
}
