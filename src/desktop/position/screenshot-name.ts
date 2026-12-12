import type { Point } from "./types";

// A number as the game writes it: optional sign, decimals and, for tiny values, an exponent.
const NUMBER = String.raw`-?\d+(?:\.\d+)?(?:E[+-]?\d+)?`;

// <yyyy-mm-dd>[<hh-mm>]_<x>, <y>, <z>_<qx>, <qy>, <qz>, <qw>[_<extra>] (<k>).png
const NAME = new RegExp(
    String.raw`^\d{4}-\d{2}-\d{2}\[\d{2}-\d{2}\]_(${NUMBER}), (${NUMBER}), (${NUMBER})_(${NUMBER}), (${NUMBER}), (${NUMBER}), (${NUMBER})(?:_[^ ]+)? \(\d+\)\.png$`,
    "i",
);

type Quaternion = { x: number; y: number; z: number; w: number };

// The game's y axis points up: the heading is the angle of the forward direction on the ground.
export function headingOf({ x, y, z, w }: Quaternion): number {
    const degrees = (Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI;
    return (degrees + 360) % 360;
}

export function parseScreenshotName(name: string): { position: Point; rotation: number } | null {
    const match = NAME.exec(name);
    if (!match) {
        return null;
    }
    const [x, y, z, qx, qy, qz, qw] = match.slice(1).map(Number);
    return { position: { x, y, z }, rotation: headingOf({ x: qx, y: qy, z: qz, w: qw }) };
}
