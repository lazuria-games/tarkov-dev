import { expect, test } from "@rstest/core";

import type { LabelSet } from "../labels/types";
import type { QuestState, QuestStatus } from "../tracker/types";
import { defaultViews } from "../views/types";
import type { QuestView } from "../views/types";
import { mapIndex } from "./quest-maps";
import { questFilterOptions, questSections, validQuestView } from "./quest-list";
import type { SectionQuest } from "./quest-list";

const maps = mapIndex([
    { id: "m-customs", name: "Customs", normalizedName: "customs" },
    { id: "m-woods", name: "Woods", normalizedName: "woods" },
]);

const quest = (
    id: string,
    name: string,
    trader: { id: string; name: string },
    mapIds: string[],
    extra: Partial<SectionQuest> = {},
): SectionQuest => ({
    id,
    name,
    factionName: "Any",
    trader,
    map: null,
    objectives: [{ type: "visit", maps: mapIds.map((id) => ({ id })) }],
    ...extra,
});

const prapor = { id: "prapor", name: "Prapor" };
const skier = { id: "skier", name: "Skier" };

const QUESTS = [
    quest("a", "Alpha", prapor, [], {
        objectives: [
            { type: "visit", maps: [{ id: "m-customs" }, { id: "m-woods" }] },
            { type: "giveItem", foundInRaid: true },
        ],
    }),
    quest("b", "Bravo", skier, ["m-customs"]),
    quest("c", "Charlie", prapor, []),
    quest("d", "Delta", skier, ["m-customs"], { factionName: "BEAR" }),
];

const st = (state: QuestState): QuestStatus => ({ state, source: "log" });
const statuses = new Map<string, QuestStatus>([
    ["a", st("accepted")],
    ["b", st("accepted")],
    ["c", st("available")],
    ["d", st("accepted")],
]);

const groups: LabelSet = {
    labels: [
        { id: "g-kappa", name: "Kappa" },
        { id: "g-solo", name: "Solo" },
    ],
    assigned: { a: ["g-kappa"] },
};

const sections = (view: Partial<QuestView>, search = "", set: LabelSet = groups) =>
    questSections(QUESTS, {
        statuses,
        faction: "USEC",
        view: { ...defaultViews.quests, state: "all", ...view },
        search,
        tracked: ["b"],
        groups: set,
        maps,
    });

const run = (view: Partial<QuestView>, search = "") => sections(view, search).map((s) => [s.key, s.questIds]);

test("groups by map with Any map last", () => {
    expect(run({ groupBy: "map" })).toEqual([
        ["tracked", ["b"]],
        ["map:customs", ["a", "b"]],
        ["map:woods", ["a"]],
        ["map:any", ["c"]],
    ]);
});

test("groups by trader", () => {
    expect(run({ groupBy: "trader" })).toEqual([
        ["tracked", ["b"]],
        ["trader:prapor", ["a", "c"]],
        ["trader:skier", ["b"]],
    ]);
});

test("groups by the player's groups with No group last", () => {
    expect(run({ groupBy: "group" })).toEqual([
        ["tracked", ["b"]],
        ["group:g-kappa", ["a"]],
        ["group:none", ["b", "c"]],
    ]);
});

test("without grouping there is one list", () => {
    expect(run({ groupBy: "none" })).toEqual([
        ["tracked", ["b"]],
        ["all", ["a", "b", "c"]],
    ]);
});

test("filters work under any grouping", () => {
    const by = { groupBy: "trader" as const };
    expect(run({ ...by, map: "customs" })).toEqual([
        ["tracked", ["b"]],
        ["trader:prapor", ["a"]],
        ["trader:skier", ["b"]],
    ]);
    expect(run({ ...by, map: "any" })).toEqual([["trader:prapor", ["c"]]]);
    expect(run({ ...by, firOnly: true })).toEqual([["trader:prapor", ["a"]]]);
    expect(run({ ...by, state: "active", group: "none" })).toEqual([
        ["tracked", ["b"]],
        ["trader:skier", ["b"]],
    ]);
    expect(run({ groupBy: "map", trader: "skier" })).toEqual([
        ["tracked", ["b"]],
        ["map:customs", ["b"]],
    ]);
});

test("filtering by the grouped map keeps only its section", () => {
    expect(run({ groupBy: "map", map: "customs" })).toEqual([
        ["tracked", ["b"]],
        ["map:customs", ["a", "b"]],
    ]);
    expect(run({ groupBy: "group", group: "g-kappa" })).toEqual([["group:g-kappa", ["a"]]]);
});

test("tracked only leaves out the Tracked section", () => {
    expect(run({ groupBy: "map", trackedOnly: true })).toEqual([["map:customs", ["b"]]]);
});

test("a filter on something that no longer exists counts as all", () => {
    const options = questFilterOptions(QUESTS, "USEC", maps);
    const gone = { ...defaultViews.quests, map: "gone", trader: "gone", group: "gone" };
    expect(validQuestView(gone, options, groups)).toMatchObject({ map: "all", trader: "all", group: "all" });
    expect(validQuestView({ ...gone, map: "any", group: "none" }, options, groups)).toMatchObject({
        map: "any",
        group: "none",
    });
    expect(validQuestView({ ...gone, map: "woods", trader: "skier", group: "g-solo" }, options, groups)).toMatchObject({
        map: "woods",
        trader: "skier",
        group: "g-solo",
    });
});

test("search and faction still apply", () => {
    expect(run({ groupBy: "none" }, " BRA ")).toEqual([
        ["tracked", ["b"]],
        ["all", ["b"]],
    ]);
    expect(run({ groupBy: "none" }).flatMap(([, ids]) => ids)).not.toContain("d");
    const options = questFilterOptions(QUESTS, "USEC", maps);
    expect(options.maps).toEqual([
        { key: "customs", name: "Customs" },
        { key: "woods", name: "Woods" },
    ]);
    expect(options.traders).toEqual([prapor, skier]);
});

test("a trader without a name is Unknown trader", () => {
    const nameless = [quest("x", "X", { id: "t" } as { id: string; name: string }, [])];
    expect(questFilterOptions(nameless, "USEC", maps).traders).toEqual([{ id: "t", name: "Unknown trader" }]);
});

test("sections have readable titles", () => {
    const titles = (view: Partial<QuestView>) => sections(view).map((s) => s.title);
    expect(titles({ groupBy: "map" })).toEqual(["★ Tracked", "Customs", "Woods", "Any map"]);
    expect(titles({ groupBy: "trader" })).toEqual(["★ Tracked", "Prapor", "Skier"]);
    expect(titles({ groupBy: "group" })).toEqual(["★ Tracked", "Kappa", "No group"]);
    expect(titles({ groupBy: "none" })).toEqual(["★ Tracked", "All quests"]);
});

test("No group stays last even when a group name sorts after it", () => {
    const set: LabelSet = {
        labels: [{ id: "g-zero", name: "Zero hour" }],
        assigned: { a: ["g-zero"] },
    };
    expect(sections({ groupBy: "group" }, "", set).map((s) => [s.key, s.title])).toEqual([
        ["tracked", "★ Tracked"],
        ["group:g-zero", "Zero hour"],
        ["group:none", "No group"],
    ]);
});

test("Any map stays last even when a map name sorts after it", () => {
    const late = mapIndex([{ id: "m-customs", name: "Zone", normalizedName: "zone" }]);
    const result = questSections(QUESTS, {
        statuses,
        faction: "USEC",
        view: { ...defaultViews.quests, state: "all", groupBy: "map" },
        search: "",
        tracked: [],
        groups,
        maps: late,
    });
    expect(result.map((s) => s.title)).toEqual(["Unknown map", "Zone", "Any map"]);
});

test("variants join their base map in sections", () => {
    const variants = mapIndex([
        { id: "m-factory", name: "Factory", normalizedName: "factory" },
        { id: "m-night", name: "Night Factory", normalizedName: "night-factory" },
    ]);
    const q = quest("v", "Vee", prapor, ["m-night", "m-factory"]);
    const result = questSections([q], {
        statuses: new Map(),
        faction: "USEC",
        view: { ...defaultViews.quests, state: "all", groupBy: "map" },
        search: "",
        tracked: [],
        groups,
        maps: variants,
    });
    expect(result.map((s) => [s.key, s.questIds])).toEqual([["map:factory", ["v"]]]);
});

test("a firOnly filter needs a found-in-raid hand-in", () => {
    const q = quest("n", "Nope", prapor, [], { objectives: [{ type: "giveItem", foundInRaid: false }] });
    const result = questSections([q], {
        statuses: new Map(),
        faction: "USEC",
        view: { ...defaultViews.quests, state: "all", groupBy: "none", firOnly: true },
        search: "",
        tracked: [],
        groups,
        maps,
    });
    expect(result).toEqual([]);
});

test("each stale filter is fixed on its own", () => {
    const options = questFilterOptions(QUESTS, "USEC", maps);
    const base = { ...defaultViews.quests, map: "customs", trader: "skier", group: "g-kappa" };
    expect(validQuestView({ ...base, map: "gone" }, options, groups)).toMatchObject({
        map: "all",
        trader: "skier",
        group: "g-kappa",
    });
    expect(validQuestView({ ...base, trader: "gone" }, options, groups)).toMatchObject({
        map: "customs",
        trader: "all",
        group: "g-kappa",
    });
    expect(validQuestView({ ...base, group: "gone" }, options, groups)).toMatchObject({
        map: "customs",
        trader: "skier",
        group: "all",
    });
});

test("filtering by a group hides the quest's other groups", () => {
    const set: LabelSet = {
        labels: [
            { id: "g-kappa", name: "Kappa" },
            { id: "g-raid", name: "Raid night" },
        ],
        assigned: { a: ["g-kappa", "g-raid"] },
    };
    expect(sections({ groupBy: "group", group: "g-kappa" }, "", set).map((s) => s.key)).toEqual(["group:g-kappa"]);
});
