// Leaflet ships no types. Only the parts the app uses are declared here.
declare module "leaflet" {
    namespace L {
        type LatLngTuple = [number, number];
        type LatLng = { lat: number; lng: number };
        type PointTuple = [number, number];
        type ViewOptions = { animate?: boolean; padding?: PointTuple; maxZoom?: number };

        interface Evented {
            on(types: string, listener: () => void): this;
            once(types: string, listener: () => void): this;
            off(types: string, listener: () => void): this;
            off(): this; // every listener
            listens(type: string): boolean;
            fire(type: string): this;
        }

        interface Layer extends Evented {
            addTo(target: Map | LayerGroup): this;
            remove(): this;
        }
        interface LayerGroup extends Layer {
            getLayers(): Layer[];
        }
        interface DivIcon {
            options: object;
        }
        interface Marker extends Layer {
            options: Record<string, unknown>;
            getLatLng(): LatLng;
            getElement(): HTMLElement | undefined;
            bindPopup(content: HTMLElement): this;
            openPopup(): this;
            closePopup(): this;
            isPopupOpen(): boolean;
        }
        interface LatLngBounds {
            contains(position: LatLng | LatLngTuple): boolean;
        }

        interface Map extends Evented {
            setView(center: LatLngTuple, zoom: number, options?: ViewOptions): this;
            fitBounds(bounds: LatLngBounds | LatLngTuple[], options?: ViewOptions): this;
            invalidateSize(options?: ViewOptions): this;
            stop(): this;
            setMaxBounds(bounds: LatLngBounds | LatLngTuple[] | null): this;
            panInsideBounds(bounds: LatLngBounds, options?: ViewOptions): this;
            options: { maxBounds?: LatLngBounds | null };
            remove(): this;
            getCenter(): LatLng;
            getZoom(): number;
            getMinZoom(): number;
            getMaxZoom(): number;
            getBounds(): LatLngBounds;
            getPane(name: string): HTMLElement | undefined;
            createPane(name: string): HTMLElement;
            getContainer(): HTMLElement;
            eachLayer(callback: (layer: Layer) => void): this;
            // Leaflet's own state: an animated zoom is under way.
            _animatingZoom?: boolean;
            // And its pans, with the element they move.
            _panAnim?: Evented & { _el?: HTMLElement };
            // Set by the map page.
            layerControl: { getContainer(): HTMLElement };
        }

        const SVG: new () => Layer;
        const CRS: { Simple: object };
        function map(element: HTMLElement, options?: Record<string, unknown>): Map;
        function marker(position: LatLngTuple, options?: Record<string, unknown>): Marker;
        function polygon(positions: LatLngTuple[], options?: Record<string, unknown>): Layer;
        function layerGroup(layers?: Layer[]): LayerGroup;
        function divIcon(options: Record<string, unknown>): DivIcon;
    }
    export default L;
}
