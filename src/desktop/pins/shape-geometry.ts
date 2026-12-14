import type L from "leaflet";

import type { PinShape, Spot } from "./types";

// Leaflet's own circle is in pixels of one direction only. Enough sides to look round at any zoom.
const CIRCLE_SIDES = 64;

const toCentimeter = (meters: number) => Math.round(meters * 100) / 100;

export const toLatLng = ({ x, z }: Spot): L.LatLngTuple => [z, x];
export const toSpot = ({ lat, lng }: L.LatLng): Spot => ({ x: toCentimeter(lng), z: toCentimeter(lat) });

export const middle = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
export const distance = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

// The points to draw the shape of a pin through.
export function outlineOf(spot: Spot, shape: PinShape): Spot[] {
    switch (shape.kind) {
        case "line":
            return [spot, ...shape.points];
        case "area":
            return shape.points;
        case "circle":
            return Array.from({ length: CIRCLE_SIDES }, (_side, index) => {
                const angle = (index / CIRCLE_SIDES) * 2 * Math.PI;
                return { x: spot.x + shape.radius * Math.cos(angle), z: spot.z + shape.radius * Math.sin(angle) };
            });
    }
}
