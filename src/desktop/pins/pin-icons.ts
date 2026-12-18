import {
    mdiAccountGroup,
    mdiAlert,
    mdiCrosshairs,
    mdiEye,
    mdiFlag,
    mdiHelp,
    mdiHome,
    mdiMapMarker,
    mdiRun,
    mdiSkull,
    mdiStar,
    mdiTreasureChest,
} from "@mdi/js";

import { defaultLook } from "./types";
import "./own-pins.css";

// A sign is drawn in the pin's color, an icon of the map as it is.
export type PinIcon = { id: string; name: string } & ({ path: string } | { image: string });

const sign = (id: string, name: string, path: string): PinIcon => ({ id, name, path });
// The id is the file's name.
const image = (id: string, name: string): PinIcon => ({
    id,
    name,
    image: `${process.env.PUBLIC_URL}/maps/interactive/${id}.png`,
});

export const PIN_ICONS: { title: string; icons: PinIcon[] }[] = [
    {
        title: "Signs",
        icons: [
            sign("mapMarker", "Marker", mdiMapMarker),
            sign("flag", "Flag", mdiFlag),
            sign("star", "Star", mdiStar),
            sign("alert", "Warning", mdiAlert),
            sign("help", "Question", mdiHelp),
            sign("eye", "Lookout", mdiEye),
            sign("crosshairs", "Target", mdiCrosshairs),
            sign("skull", "Skull", mdiSkull),
            sign("run", "Route", mdiRun),
            sign("accountGroup", "Squad", mdiAccountGroup),
            sign("treasureChest", "Stash", mdiTreasureChest),
            sign("home", "Safe place", mdiHome),
        ],
    },
    {
        title: "Spawns",
        icons: [
            image("spawn_pmc", "PMC spawn"),
            image("spawn_scav", "Scav spawn"),
            image("spawn_sniper_scav", "Sniper Scav spawn"),
            image("spawn_boss", "Boss spawn"),
            image("spawn_cultist-priest", "Cultist spawn"),
            image("spawn_rogue", "Rogue spawn"),
            image("spawn_bloodhound", "Bloodhound spawn"),
            image("spawn_black-div", "Black Division spawn"),
            image("spawn_af", "AF spawn"),
        ],
    },
    {
        title: "Loot",
        icons: [
            image("loose_loot", "Loose loot"),
            image("container_weapon-box", "Weapon box"),
            image("container_wooden-ammo-box", "Wooden ammo box"),
            image("container_grenade-box", "Grenade box"),
            image("container_crate", "Crate"),
            image("container_wooden-crate", "Wooden crate"),
            image("container_toolbox", "Toolbox"),
            image("container_duffle-bag", "Duffle bag"),
            image("container_plastic-suitcase", "Plastic suitcase"),
            image("container_medbag", "Medbag"),
            image("container_medcase", "Medcase"),
            image("container_jacket", "Jacket"),
            image("container_drawer", "Drawer"),
            image("container_safe", "Safe"),
            image("container_cash-register", "Cash register"),
            image("container_pc-block", "PC block"),
            image("container_dead-scav", "Dead Scav"),
            image("container_ground-cache", "Ground cache"),
            image("container_buried-barrel-cache", "Buried barrel cache"),
            image("container_festive-airdrop-supply-crate", "Festive supply crate"),
        ],
    },
    {
        title: "Extracts",
        icons: [
            image("extract_pmc", "PMC extract"),
            image("extract_scav", "Scav extract"),
            image("extract_shared", "Shared extract"),
            image("extract_transit", "Transit"),
        ],
    },
    {
        title: "Other",
        icons: [
            image("hazard", "Hazard"),
            image("hazard_mortar", "Mortar"),
            image("quest_item", "Quest item"),
            image("quest_objective", "Quest objective"),
            image("key", "Key"),
            image("keycard", "Keycard"),
            image("lock", "Lock"),
            image("switch", "Switch"),
            image("stationarygun", "Stationary gun"),
            image("btr_stop", "BTR stop"),
        ],
    },
];

export const DEFAULT_ICON = defaultLook.icon;
export const PIN_SIZE = 34; // px, with its ring

const byId = new Map(PIN_ICONS.flatMap(({ icons }) => icons).map((icon) => [icon.id, icon]));

export const isPinIcon = (id: string): boolean => byId.has(id);
// The default one for an id this version doesn't know.
export const iconOf = (id: string): PinIcon => byId.get(id) ?? (byId.get(DEFAULT_ICON) as PinIcon);

// What a pin's element on the map holds. The color must be a checked one: it goes into the HTML as it is.
export function pinHtml({ icon, color }: { icon: string; color: string }): string {
    const shown = iconOf(icon);
    const inside =
        "path" in shown
            ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${shown.path}"/></svg>`
            : `<img src="${shown.image}" alt="" />`;
    return `<span class="desktop-own-pin" style="border-color: ${color}">${inside}</span>`;
}
