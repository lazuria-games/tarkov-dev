import { expect, test } from "@rstest/core";

import type { QuestStatus } from "../tracker/types";
import { questGroups } from "./quest-list";

const q = (id: string, name: string, trader: string, factionName = "Any") => ({
    id,
    name,
    trader: { name: trader },
    factionName,
});

const QUESTS = [
    q("1", "Debut", "Prapor"),
    q("2", "Shootout picnic", "Prapor"),
    q("3", "Shortage", "Therapist"),
    q("4", "Delivery from the past", "Prapor"),
    q("5", "Textile - Part 1", "Ragman", "BEAR"),
    q("6", "Background check", "Mechanic"),
];

const statuses = new Map<string, QuestStatus>([
    ["1", { state: "turnedIn", source: "log" }],
    ["2", { state: "accepted", source: "log" }],
    ["3", { state: "readyToTurnIn", source: "manual" }],
    ["4", { state: "available", source: "inferred" }],
    ["5", { state: "accepted", source: "log" }],
    ["6", { state: "locked", source: "inferred" }],
]);

const all = { filter: "all" as const, search: "", faction: "USEC" as const };

test("groups by trader A to Z", () => {
    expect(questGroups(QUESTS, statuses, all)).toEqual([
        { trader: "Mechanic", quests: ["6"] },
        { trader: "Prapor", quests: ["1", "4", "2"] },
        { trader: "Therapist", quests: ["3"] },
    ]);
});

test("active filter keeps accepted and ready", () => {
    expect(questGroups(QUESTS, statuses, { ...all, filter: "active" })).toEqual([
        { trader: "Prapor", quests: ["2"] },
        { trader: "Therapist", quests: ["3"] },
    ]);
});

test("search ignores case and spaces", () => {
    expect(questGroups(QUESTS, statuses, { ...all, search: "  SHO " })).toEqual([
        { trader: "Prapor", quests: ["2"] },
        { trader: "Therapist", quests: ["3"] },
    ]);
});

test("drops the other faction", () => {
    expect(questGroups(QUESTS, statuses, { ...all, faction: "BEAR" }).map((g) => g.trader)).toContain("Ragman");
    expect(questGroups(QUESTS, statuses, all).map((g) => g.trader)).not.toContain("Ragman");
});

test("drops empty traders", () => {
    expect(questGroups(QUESTS, statuses, { ...all, filter: "failed" })).toEqual([]);
});
