import { baseMapKey } from "../quests/quest-maps";
import type { Position } from "../quests/quest-pins";
import { sameSpot } from "./places";
import type { Photo, PhotoPlace, PinKind } from "./types";

// The fields read from the store's quest and map objects. Parts of a map can be missing or null.
export type LostQuest = { id: string; objectives: { id: string }[] };
type Spots = { position: Position }[] | null;
export type LostMap = {
    normalizedName: string;
    spawns?: Spots;
    lootContainers?: Spots;
    lootLoose?: Spots;
    stationaryWeapons?: Spots;
    btrStops?: Position[] | null;
    transits?: Spots;
    extracts?: { faction?: string | null; position: Position }[] | null;
    locks?: Spots;
    switches?: Spots;
    hazards?: Spots;
    artillery?: { zones?: Spots } | null;
};

const positions = (spots: Spots | undefined): Position[] => (spots ?? []).map((spot) => spot.position);
// The map page draws an extract without a faction as a shared one.
const extracts = (map: LostMap, faction: string) =>
    positions(map.extracts?.filter((extract) => (extract.faction ?? "shared") === faction));

const SPOTS: Record<PinKind, (map: LostMap) => Position[]> = {
    "spawn": (map) => positions(map.spawns),
    "container": (map) => positions(map.lootContainers),
    "loose-loot": (map) => positions(map.lootLoose),
    "stationarygun": (map) => positions(map.stationaryWeapons),
    "btr-stop": (map) => map.btrStops ?? [],
    "transit": (map) => positions(map.transits),
    "extract_pmc": (map) => extracts(map, "pmc"),
    "extract_scav": (map) => extracts(map, "scav"),
    "extract_shared": (map) => extracts(map, "shared"),
    "lock": (map) => positions(map.locks),
    "switch": (map) => positions(map.switches),
    "hazard": (map) => [...positions(map.hazards), ...positions(map.artillery?.zones)],
};

// Photos whose place isn't in the game's data any more, or whose own pin was deleted. Without any
// quests, or any maps, the data hasn't loaded, so nothing of that sort counts as lost. The player can
// have no own pins at all, so there it is null that says they haven't loaded.
export function lostPhotos(
    photos: Photo[],
    data: { quests: LostQuest[]; maps: LostMap[]; ownPinIds: Set<string> | null },
): Photo[] {
    const { quests, maps, ownPinIds } = data;
    const questIds = new Set(quests.map((quest) => quest.id));
    const objectiveIds = new Set(quests.flatMap((quest) => quest.objectives.map((objective) => objective.id)));

    const pinExists = (place: Extract<PhotoPlace, { kind: "pin" }>) =>
        maps.some(
            (map) =>
                baseMapKey(map.normalizedName) === baseMapKey(place.map) &&
                SPOTS[place.pin](map).some((position) => sameSpot(position, place.position)),
        );

    return photos.filter(({ place }) => {
        switch (place.kind) {
            case "quest":
                return quests.length > 0 && !questIds.has(place.questId);
            // A lost pin's photo still shows under its objective.
            case "objective":
            case "objectivePin":
                return quests.length > 0 && !objectiveIds.has(place.objectiveId);
            case "pin":
                return maps.length > 0 && !pinExists(place);
            case "ownPin":
                return ownPinIds !== null && !ownPinIds.has(place.pinId);
        }
    });
}
