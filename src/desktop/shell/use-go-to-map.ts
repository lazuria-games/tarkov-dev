import { useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

// Returns a function that moves the app to a map. It does nothing when that map is already shown:
// navigating there again would drop what the player is looking at on it. The function never changes,
// so an effect that uses it doesn't run on every route change.
export function useGoToMap(): (mapKey: string) => void {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const latestRef = useRef({ navigate, pathname });
    latestRef.current = { navigate, pathname };
    return useCallback((mapKey: string) => {
        const path = `/map/${mapKey}`;
        if (latestRef.current.pathname !== path) {
            void latestRef.current.navigate(path);
        }
    }, []);
}
