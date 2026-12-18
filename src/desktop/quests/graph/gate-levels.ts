// The loyalty level of each of the game's counters of finished quests, by the counter's id
// (`variableId` in json.tarkov.dev, which doesn't say the level). From the quests' pages of the
// official wiki, 2026-12-03. A counter missing here only leaves the level out of the gate's name.
export const GATE_LEVELS: Record<string, number> = {
    // Jaeger
    "6a43a01ccc83aceedd35f09c": 1,
    "6a43a095bfef0cd74c298963": 2,
    "6a43a13633c97d216dfc85de": 3,
    "6a43a16dde81644a7951f31b": 4,
    // Mechanic
    "6a3171c927ca9591bf4db1c4": 1,
    "6a3c0fefbea2d2ad581c090b": 2,
    "6a3cf95c6b35530c4a4f532e": 3,
    "6a3d1c0990e9ffe15463e961": 4,
    // Peacekeeper
    "6a5ba40fe5c4eaef5610f232": 1,
    "6a5ba450a7851e16ce0bde44": 2,
    "6a5ba48b8cfd0bddb3d4d2e1": 3,
    "6a5ba4c57cbb93b629051591": 4,
    // Prapor
    "6a20540cf1b67a977cc5a088": 1,
    "6a2688488bba18e0b0187a04": 2,
    "6a32651a811905ed0cac0973": 3,
    "6a326525789ae12ecb0b2807": 4,
    // Ragman
    "6a4b339f18db62e03b4f7ded": 1,
    "6a4b4e6a30dac4b01af220aa": 2,
    "6a4b9c9a60b56d421cceea18": 3,
    // Skier
    "6a59f3ba06c8949abad30871": 1,
    "6a5a111de1f417ac80a163e5": 2,
    "6a5a115181116e807b55f258": 3,
    "6a5a1192efde11cc7105b18f": 4,
    // Therapist
    "6a4e4ab3ecd1145894d00990": 1,
    "6a4e4aed3ded7a18126603f6": 2,
    "6a4e4b28629dc64c4001967c": 3,
    "6a56925b1c30ba5a77c7c518": 4,
};
