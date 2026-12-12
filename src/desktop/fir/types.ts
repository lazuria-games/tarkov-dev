import { emptyLabelSet, type LabelSet } from "../labels/types";

// The fields read from the store's hideout stations. The fork's hideout fetch turns each
// requirement's `attributes` into a list of { name, value }.
export type FirStation = {
    id: string;
    name: string;
    levels: {
        level: number;
        itemRequirements: {
            id: string;
            item: { id: string };
            count: number;
            attributes: { name: string; value: unknown }[];
        }[];
        stationLevelRequirements: { station: { id: string }; level: number }[];
    }[];
};

// stationId → highest built level; a missing station is 0.
export type BuiltLevels = Record<string, number>;

export type FirData = {
    built: BuiltLevels;
    owned: Record<string, number>;
    showNonFir: boolean;
    categories: LabelSet; // the player's item categories, assigned per item id or FIR row key
};
export const emptyFirData: FirData = { built: {}, owned: {}, showNonFir: false, categories: emptyLabelSet };

// The fields read from the store's quests (useQuestsData).
export type FirQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { name?: string };
    objectives: {
        id: string;
        type: string;
        foundInRaid?: boolean;
        count?: number;
        items?: { id: string }[];
        dogTagLevel?: number;
        minDurability?: number;
        maxDurability?: number;
    }[];
};

export type FirItem = {
    id: string;
    name: string;
    shortName: string;
    iconLink?: string | null;
    handbookCategories?: { id: string }[]; // most specific first
};

export type FirSource = {
    id: string; // objective id or hideout requirement id: the owned-count key
    kind: "quest" | "hideout";
    label: string; // "Quest name (Trader)" or "Station level N"
    need: number;
    owned: number; // the stored count, capped at need
    conditions: string[];
};

export type FirRow = {
    key: string; // "item:<itemId>", "nonFir:<itemId>" or "anyOf:<objectiveId>"
    kind: "item" | "anyOf";
    fir: boolean;
    name: string;
    iconLink: string | null;
    need: number;
    have: number;
    sources: FirSource[];
    itemIds: string[]; // the items the row accepts: one for an "item" row
};
