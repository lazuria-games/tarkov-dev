import type { Position } from "../quests/quest-pins";

export type PinKind =
    | "spawn"
    | "container"
    | "loose-loot"
    | "stationarygun"
    | "btr-stop"
    | "transit"
    | "extract_pmc"
    | "extract_scav"
    | "extract_shared"
    | "lock"
    | "switch"
    | "hazard";

// What a photo belongs to. Most pins have no id, or one that differs between variants of a map, so
// they are known by their spot; `map` is the base map's key.
export type PhotoPlace =
    | { kind: "quest"; questId: string }
    | { kind: "objective"; objectiveId: string }
    | { kind: "objectivePin"; objectiveId: string; map: string; position: Position }
    | { kind: "pin"; pin: PinKind; map: string; position: Position }
    | { kind: "ownPin"; pinId: string; map: string }; // the map is for its title once the pin is gone

export type Photo = {
    id: string; // also its file's name
    place: PhotoPlace;
    placeName: string; // the name the place had, for when it is gone
    address?: string;
    onlineOnly?: true; // there is no file, the address is shown
    addedAt: number;
};

export type Notebook = { notes: Record<string, string>; photos: Photo[] }; // notes by quest id

export const emptyNotebook: Notebook = { notes: {}, photos: [] };
