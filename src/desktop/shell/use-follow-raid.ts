import { useEffect, useRef } from "react";

import type { DesktopState } from "../desktop-state";
import { useGoToMap } from "./use-go-to-map";

// Moves the app to a raid's map once, when that raid arrives. Afterwards the user may
// look at any other map: only the next raid moves the app again.
export function useFollowRaid(raid: DesktopState["raid"]): void {
    // Compared by map and time: the same raid is a new object when it ends or the log is replayed.
    const goToMap = useGoToMap();
    const followedRef = useRef<DesktopState["raid"]>(null);
    useEffect(() => {
        const followed = followedRef.current;
        if (raid && (raid.at !== followed?.at || raid.mapKey !== followed.mapKey)) {
            followedRef.current = raid;
            goToMap(raid.mapKey);
        }
    }, [raid, goToMap]);
}
