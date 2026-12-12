import type { ReactNode } from "react";
import { useInView } from "react-intersection-observer";

import "./lazy-row.css";

type Props = {
    // The element that scrolls the rows, or null until the page has it. It must be the scrolling
    // element itself: against the window, the margin would have no effect.
    root: Element | null;
    // Mounts the row from the start.
    mounted?: boolean;
    children: ReactNode;
};

// Mounts its row when it comes near the visible area, and keeps it mounted from then on: mounting
// hundreds of rows at once froze the page. Rows with the same root share one observer.
export default function LazyRow({ root, mounted = false, children }: Props) {
    const { ref, inView } = useInView({
        root,
        skip: root === null,
        rootMargin: "600px 0px",
        triggerOnce: true,
        initialInView: mounted,
        // Without IntersectionObserver every row mounts at once.
        fallbackInView: true,
    });
    return inView ? <>{children}</> : <div ref={ref} className="desktop-lazy-row" />;
}
