import type { QuestState } from "../../tracker/types";

// The traders in the order of the graph's bands, as the game lists them.
export const TRADERS: { id: string; color: string }[] = [
    { id: "54cb50c76803fa8b248b4571", color: "#d0643f" }, // Prapor
    { id: "54cb57776803fa99248b456e", color: "#5fb0a8" }, // Therapist
    { id: "58330581ace78e27b8b10cee", color: "#6f8fd6" }, // Skier
    { id: "5935c25fb3acc3127c3d8cd9", color: "#8cc0e6" }, // Peacekeeper
    { id: "5a7c2eca46aef81a7ca2145d", color: "#9cb64f" }, // Mechanic
    { id: "5ac3b934156ae10c4430e83c", color: "#b48ad6" }, // Ragman
    { id: "5c0647fdd443bc2504c2d371", color: "#c49a55" }, // Jaeger
    { id: "579dc571d53a0658a154fbec", color: "#9a9a92" }, // Fence
    { id: "6617beeaa9cfa777ca915b7c", color: "#e08a3c" }, // Ref
    { id: "656f0f98d80a697f855d34b1", color: "#b9b27a" }, // BTR Driver
    { id: "638f541a29ffd1183d187f57", color: "#e8d66a" }, // Lightkeeper
];
export const OTHER_TRADER_COLOR = "#888888";

// The fill of a quest's box: dark behind its name, bright once the names are too small to read.
export const STATE_COLORS: Record<QuestState, { near: string; far: string }> = {
    locked: { near: "#1c1c1b", far: "#3a3936" },
    available: { near: "#1d2a33", far: "#5fa8d8" },
    accepted: { near: "#3a3816", far: "#e5e200" },
    readyToTurnIn: { near: "#4a3a10", far: "#ffa62b" },
    turnedIn: { near: "#24301f", far: "#4f7040" },
    failed: { near: "#3a2019", far: "#c2562f" },
};
