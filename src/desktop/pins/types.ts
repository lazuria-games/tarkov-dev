export type Spot = { x: number; z: number }; // in the game's meters, like every position of the map

export type PinShape =
    | { kind: "line"; points: Spot[] } // after the pin, where the line starts
    | { kind: "area"; points: Spot[] }
    | { kind: "circle"; radius: number }; // around the pin
export type ShapeKind = PinShape["kind"];

// The page's groups of layers a pin can be in; the names are also their keys.
export type PinGroup =
    "Extracts" | "Hazards" | "Landmarks" | "Loose Loot" | "Lootable Items" | "Spawns" | "Tasks" | "Usable";

// A record, not a list: adding a group to the type makes this fail to compile until it is listed here.
const GROUPS: Record<PinGroup, true> = {
    "Extracts": true,
    "Hazards": true,
    "Landmarks": true,
    "Loose Loot": true,
    "Lootable Items": true,
    "Spawns": true,
    "Tasks": true,
    "Usable": true,
};
export const PIN_GROUPS = Object.keys(GROUPS) as PinGroup[];

// Where pins without a group go.
export const CUSTOMIZED = "Customized";

// A pin the player made.
export type OwnPin = {
    id: string;
    map: string; // the base map's key: variants share their pins
    name: string;
    icon: string;
    group: PinGroup | null;
    floor: string | null; // its name in maps.json; null is the main one
    spot: Spot;
    color: string; // #rrggbb
    shape: PinShape | null;
    // How the shape looks, kept while there is none.
    width: number; // px, at any zoom
    opacity: number; // percent
    filled: boolean;
};

// A pin while it is edited. Never saved.
export type Draft = {
    pin: OwnPin;
    isNew: boolean;
    // What was drawn of the kinds not chosen now, to bring back.
    kept: { line: Spot[]; area: Spot[]; radius: number | null };
    // Points being placed. Meanwhile pin.shape is null; `before` is what giving up brings back.
    drawing: { kind: "line" | "area"; points: Spot[]; before: PinShape | null } | null;
};

export const MIN_POINTS: Record<"line" | "area", number> = { line: 1, area: 3 };
export const WIDTH = { min: 1, max: 12 };
export const OPACITY = { min: 10, max: 100 };

export const defaultLook: Pick<OwnPin, "icon" | "group" | "color" | "shape" | "width" | "opacity" | "filled"> = {
    icon: "mapMarker",
    group: null,
    color: "#ff5a4d",
    shape: null,
    width: 4,
    opacity: 90,
    filled: true,
};
