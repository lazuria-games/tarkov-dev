// Leaflet ships no types. Only the parts the app uses are declared here.
declare module "leaflet" {
    namespace L {
        type LatLngTuple = [number, number];
        type LatLng = { lat: number; lng: number };
        type PointTuple = [number, number];
        type ViewOptions = { animate?: boolean; pan?: boolean; padding?: PointTuple; maxZoom?: number };

        // What an event carries depends on its type: the listener says what it reads.
        interface Evented {
            on<E>(types: string, listener: (event: E) => void): this;
            once<E>(types: string, listener: (event: E) => void): this;
            off<E>(types: string, listener: (event: E) => void): this;
            off(): this; // every listener
            listens(type: string): boolean;
            fire(type: string, data?: object): this;
        }

        type Point = { x: number; y: number; distanceTo(other: Point): number };
        type MouseEvent = { latlng: LatLng; containerPoint: Point; originalEvent: globalThis.MouseEvent };
        // What turns one way of moving the map, or a marker, on and off.
        interface Handler {
            enable(): this;
            disable(): this;
            enabled(): boolean;
        }

        interface Layer extends Evented {
            options: Record<string, unknown>;
            addTo(target: Map | LayerGroup): this;
            remove(): this;
        }
        interface LayerGroup extends Layer {
            // Set by the map page and the app: the key of the group's row in the layer control.
            key?: string;
            getLayers(): Layer[];
            hasLayer(layer: Layer): boolean;
            addLayer(layer: Layer): this;
            removeLayer(layer: Layer): this;
            eachLayer(callback: (layer: Layer) => void): this;
        }
        // Lines and areas.
        interface Path extends Layer {
            getElement(): Element | undefined;
            setStyle(style: Record<string, unknown>): this;
            setLatLngs(positions: LatLngTuple[]): this;
            getLatLngs(): LatLng[] | LatLng[][]; // an area's are a ring deeper
            bringToFront(): this;
        }
        interface DivIcon {
            options: object;
        }
        interface Marker extends Layer {
            getLatLng(): LatLng;
            setLatLng(position: LatLng | LatLngTuple): this;
            setIcon(icon: DivIcon): this;
            // Only while the marker is on a map.
            dragging?: Handler;
            getElement(): HTMLElement | undefined;
            bindPopup(content: PopupContent | Popup): this;
            unbindPopup(): this;
            setPopupContent(content: PopupContent): this;
            getPopup(): Popup | null | undefined;
            openPopup(): this;
            closePopup(): this;
            isPopupOpen(): boolean;
        }
        type PopupContent = string | HTMLElement | ((source: Layer) => string | HTMLElement);
        interface Popup extends Layer {
            getContent(): PopupContent | undefined;
            setContent(content: PopupContent): this;
            getElement(): HTMLElement | undefined;
            isOpen(): boolean;
            update(): void;
            // Leaflet's own: the layer it is bound to.
            _source?: Layer;
        }
        interface LatLngBounds {
            contains(position: LatLng | LatLngTuple): boolean;
        }

        interface Map extends Evented {
            setView(center: LatLngTuple, zoom: number, options?: ViewOptions): this;
            fitBounds(bounds: LatLngBounds | LatLngTuple[], options?: ViewOptions): this;
            invalidateSize(options?: ViewOptions): this;
            getSize(): Point; // as it last heard of it
            panBy(offset: PointTuple, options?: ViewOptions): this;
            stop(): this;
            setMaxBounds(bounds: LatLngBounds | LatLngTuple[] | null): this;
            panInsideBounds(bounds: LatLngBounds, options?: ViewOptions): this;
            closePopup(): this; // the one open
            options: { maxBounds?: LatLngBounds | null };
            hasLayer(layer: Layer): boolean;
            addLayer(layer: Layer): this;
            removeLayer(layer: Layer): this;
            dragging: Handler;
            doubleClickZoom: Handler;
            latLngToContainerPoint(position: LatLng | LatLngTuple): Point;
            containerPointToLatLng(point: PointTuple): LatLng;
            mouseEventToLatLng(event: globalThis.MouseEvent): LatLng;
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
            layerControl: GroupedLayers;
        }

        // src/modules/leaflet-control-groupedlayer.js, with the parts of its inside the app reads.
        type OverlayOptions = {
            groupKey?: string; // the page's floors have none
            groupName: string;
            layerKey?: string;
            image?: string;
            groupCollapsed?: boolean;
        };
        interface GroupedLayers {
            getContainer(): HTMLElement;
            addTo(map: Map): this;
            addOverlay(layer: Layer, name: string, options: OverlayOptions): this;
            removeLayer(layer: Layer): this;
            removeGroupFromMap(groupKey: string): this;
            removeLayerFromMap(layerKey: string): this;
            _layers: {
                layer: Layer;
                name: string;
                key?: string;
                group: { name: string; key?: string; collapsed?: boolean };
            }[];
            _overlaysList: HTMLElement;
        }

        const SVG: new () => Layer;
        const Marker: new () => Marker;
        const LayerGroup: new () => LayerGroup;
        const CRS: { Simple: object };
        const DomEvent: {
            stop(event: Event): void;
            stopPropagation(event: Event): void;
            preventDefault(event: Event): void;
        };
        const control: { groupedLayers(base: null, overlays: null, options?: object): GroupedLayers };
        function map(element: HTMLElement, options?: Record<string, unknown>): Map;
        function marker(position: LatLngTuple, options?: Record<string, unknown>): Marker;
        function popup(): Popup;
        function polygon(positions: LatLngTuple[], options?: Record<string, unknown>): Path;
        function polyline(positions: LatLngTuple[], options?: Record<string, unknown>): Path;
        function layerGroup(layers?: Layer[]): LayerGroup;
        function divIcon(options: Record<string, unknown>): DivIcon;
    }
    export default L;
}
