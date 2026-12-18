// A file in the screenshots folder. `modified` is its write time in epoch milliseconds.
export type ScreenshotFile = { name: string; modified: number };

export type Point = { x: number; y: number; z: number };

// `rotation` is the heading in degrees, clockwise, 0 to 360, as settings.playerPosition takes it.
export type TrailPoint = { file: string; at: number; position: Point; rotation: number };

// `map` is the fork's map key. Null means there is nothing to draw.
export type Trail = { map: string; points: TrailPoint[] } | null;

export type ScreenshotStatus = { state: "idle" | "watching" | "missing-folder" | "error"; message?: string };
