import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";

import type { DesktopState } from "../desktop-state";

// Moves the app to a raid's map once, when that raid arrives. Afterwards the user may
// look at any other map: only the next raid moves the app again.
export function useFollowRaid(raid: DesktopState["raid"]): void {
    // navigate changes on every route change, so the effect below also runs when the user
    // picks another map. Remembering the raid already followed keeps that from undoing it.
    const navigate = useNavigate();
    const followedRef = useRef<DesktopState["raid"]>(null);
    useEffect(() => {
        if (raid && raid !== followedRef.current) {
            followedRef.current = raid;
            navigate(`/map/${raid.mapKey}`);
        }
    }, [raid, navigate]);
}
