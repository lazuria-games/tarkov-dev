import React, { Suspense, useCallback, useEffect, useReducer, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";

import Loading from "../../components/loading/index.jsx";
import { useMapImagesSortedArray } from "../../features/maps/index.js";
import WindowFocusHandler from "../../modules/window-focus-handler.mjs";
import { desktopReducer, initialDesktopState } from "../desktop-state";
import { LogFollower } from "../game-files/log-follower";
import { listDir, readAppended, setReadRoots } from "../game-files/tauri-bridge";
import { type DesktopSettings, loadDesktopSettings, saveDesktopSettings } from "../persistence";
import SettingsDialog from "./SettingsDialog";
import StatusStrip from "./StatusStrip";
import "./desktop.css";

const MapPage = React.lazy(() => import("../../pages/map/index.jsx"));

const FALLBACK_MAP = "customs";

type MapImage = { key: string; name: string; projection?: string };

export default function DesktopApp() {
    const [state, dispatch] = useReducer(desktopReducer, initialDesktopState);
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const maps = (useMapImagesSortedArray() as MapImage[]).filter((map) => map.projection === "interactive");

    const mapName = useCallback((mapKey: string) => maps.find((map) => map.key === mapKey)?.name ?? mapKey, [maps]);
    const currentMap = /^\/map\/([^/]+)/.exec(location.pathname)?.[1] ?? "";

    useEffect(() => {
        let cancelled = false;
        loadDesktopSettings()
            .then((settings) => {
                if (!cancelled) {
                    dispatch({ type: "settingsLoaded", settings });
                }
            })
            .catch((error) => dispatch({ type: "logStatus", status: { state: "error", message: String(error) } }))
            .finally(() => !cancelled && setSettingsLoaded(true));
        return () => {
            cancelled = true;
        };
    }, []);

    // (Re)start following the logs whenever the folder changes.
    const logsDir = state.settings.logsDir;
    useEffect(() => {
        if (!settingsLoaded) {
            return;
        }
        let cancelled = false;
        let follower: LogFollower | null = null;
        setReadRoots([logsDir])
            .then(() => {
                if (cancelled) {
                    return;
                }
                follower = new LogFollower(
                    { listDir, readAppended },
                    logsDir,
                    (events) => dispatch({ type: "raidEvents", events }),
                    (status) => dispatch({ type: "logStatus", status }),
                );
                follower.start();
            })
            .catch((error) => dispatch({ type: "logStatus", status: { state: "error", message: String(error) } }));
        return () => {
            cancelled = true;
            follower?.stop();
        };
    }, [settingsLoaded, logsDir]);

    // A raid loading a known map moves the app to that map.
    const raid = state.raid;
    useEffect(() => {
        if (raid) {
            navigate(`/map/${raid.mapKey}`);
        }
    }, [raid, navigate]);

    const saveSettings = (settings: DesktopSettings) => {
        setSettingsOpen(false);
        saveDesktopSettings(settings).catch((error) =>
            dispatch({
                type: "logStatus",
                status: { state: "error", message: `settings not saved: ${String(error)}` },
            }),
        );
        dispatch({ type: "logsDirChanged", settings });
    };

    return (
        <>
            <WindowFocusHandler />
            <div className="desktop-bar navigation">
                <span className="desktop-tab">Map</span>
                <select
                    className="desktop-map-select"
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
                <StatusStrip state={state} mapName={mapName} />
                <button type="button" className="desktop-settings-button" onClick={() => setSettingsOpen(true)}>
                    ⚙ Settings
                </button>
            </div>
            <Routes>
                <Route
                    path="/map/:currentMap"
                    element={
                        <Suspense fallback={<Loading />}>
                            <MapPage />
                        </Suspense>
                    }
                />
                {/* Also catches the map popups' quest links, which have no page in the app yet. */}
                <Route path="*" element={<Navigate to={`/map/${raid?.mapKey ?? FALLBACK_MAP}`} replace />} />
            </Routes>
            {settingsOpen && (
                <SettingsDialog
                    open
                    settings={state.settings}
                    onClose={() => setSettingsOpen(false)}
                    onSave={saveSettings}
                />
            )}
        </>
    );
}
