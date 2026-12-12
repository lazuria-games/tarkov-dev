import { useLayoutEffect, useRef } from "react";

// Shows an element that Leaflet made. It is moved in and out, never rebuilt: its ticks, its closed
// groups and its listeners live in the element itself.
export default function LayersHost({ element }: { element: HTMLElement }) {
    const hostRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        hostRef.current?.appendChild(element);
        return () => element.remove();
    }, [element]);
    return <div ref={hostRef} className="desktop-panel-layers" />;
}
