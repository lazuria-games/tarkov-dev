import type { Camera } from "./graph-focus";
import type { Choice } from "./types";

// What the graph remembers while the app is open. A restart starts again from everything.
export type GraphMemory = {
    choice: Choice | null;
    // With the choice it belongs to. Null: the graph shows everything, whatever its size.
    camera: (Camera & { choice: Choice | null }) | null;
};

export const graphMemory: GraphMemory = { choice: null, camera: null };

export function forgetGraph() {
    graphMemory.choice = null;
    graphMemory.camera = null;
}
