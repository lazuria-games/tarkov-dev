import { type RefObject, useLayoutEffect } from "react";

// Keeps --desktop-bar-height at the height of the top bar, which grows when a banner shows. The
// Quests and FIR pages fill the rest of the window with it.
export function useBarHeight(ref: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const bar = ref.current;
        if (!bar) {
            return;
        }
        let height = -1;
        const update = () => {
            // Rounded up: a fraction of a pixel too little would give the window a scrollbar.
            const next = Math.ceil(bar.getBoundingClientRect().height);
            if (next === height) {
                return;
            }
            height = next;
            document.documentElement.style.setProperty("--desktop-bar-height", `${height}px`);
            // The map page measures the bar only when it opens and on a window resize.
            window.dispatchEvent(new Event("resize"));
        };
        update();
        if (typeof window.ResizeObserver === "undefined") {
            return;
        }
        const observer = new window.ResizeObserver(update);
        observer.observe(bar);
        return () => observer.disconnect();
    }, [ref]);
}
