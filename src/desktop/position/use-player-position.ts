import { useEffect, useMemo, useRef } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router";

import { setPlayerPosition } from "#src/features/settings/settingsSlice";
import type { DesktopState } from "../desktop-state";
import { trailSet } from "./positionSlice";
import { raidTrail } from "./trail";
import type { ScreenshotFile, Trail, TrailPoint } from "./types";

// `last` is when the raid's last screenshot with a position was taken, in epoch milliseconds.
export type ScreenshotInfo = { last: number | null; withoutPosition: number };

const lastPoint = (trail: Trail): TrailPoint | null => trail?.points[trail.points.length - 1] ?? null;

// Positions come from the file names, so equal names mean an equal drawing.
const sameTrail = (left: Trail, right: Trail) =>
    left?.map === right?.map &&
    left?.points.length === right?.points.length &&
    (left?.points ?? []).every((point, index) => point.file === right?.points[index].file);

// Draws the raid's screenshots on the map, as the player arrow and the trail, and moves the
// app to the raid's map when a new screenshot arrives.
export function usePlayerPosition(
    raid: DesktopState["raid"],
    lastUnknownMap: string | null,
    files: ScreenshotFile[],
): ScreenshotInfo {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    // On an unknown map `raid` is still the previous raid, so nothing can be drawn.
    const mapKey = raid && lastUnknownMap === null ? raid.mapKey : null;
    const raidAt = raid?.at ?? "";
    const endedAt = raid?.endedAt ?? null;
    const { trail, info } = useMemo(() => {
        if (mapKey === null) {
            return { trail: null, info: { last: null, withoutPosition: 0 } };
        }
        const { points, withoutPosition } = raidTrail(files, raidAt, endedAt);
        const trail: Trail = points.length > 0 ? { map: mapKey, points } : null;
        return { trail, info: { last: lastPoint(trail)?.at ?? null, withoutPosition } };
    }, [mapKey, raidAt, endedAt, files]);

    // What the store shows now; undefined until the first render replaced whatever arrow
    // localStorage kept from an earlier run.
    const shownRef = useRef<Trail | undefined>(undefined);
    // The last screenshot that moved the app. Kept while nothing is shown, so a screenshot
    // that comes back (the folder changed and changed back) doesn't move the app again.
    const followedRef = useRef<TrailPoint | null>(null);
    useEffect(() => {
        const shown = shownRef.current;
        if (shown !== undefined && sameTrail(shown, trail)) {
            return;
        }
        shownRef.current = trail;
        dispatch(trailSet(trail));

        const last = lastPoint(trail);
        // The map counts too: a screenshot can be listed before the log names its raid.
        if (shown === undefined || shown?.map !== trail?.map || lastPoint(shown)?.file !== last?.file) {
            dispatch(
                setPlayerPosition(
                    trail && last ? { map: trail.map, position: last.position, rotation: last.rotation } : null,
                ),
            );
        }

        // An older file becomes the last one when the player deletes screenshots: stay put then.
        const followed = followedRef.current;
        if (trail && last && (!followed || (last.file !== followed.file && last.at >= followed.at))) {
            followedRef.current = last;
            navigate(`/map/${trail.map}`);
        }
    }, [trail, dispatch, navigate]);

    return info;
}
