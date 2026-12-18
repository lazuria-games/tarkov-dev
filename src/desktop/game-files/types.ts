// A raid started loading a map. `raw` is the game's own map name, `mapKey` the fork's
// map key (null when the name is not known), `at` the log timestamp in local time.
export type RaidMapLoaded = {
    type: "raidMapLoaded";
    raw: string;
    mapKey: string | null;
    at: string;
};

// The game went back to the menu. Also logged, repeatedly, while in the menu.
// `at` is the log timestamp in local time.
export type RaidEnded = { type: "raidEnded"; at: string };

export type LogStatus = {
    state: "idle" | "watching" | "missing-folder" | "error";
    session?: string;
    message?: string;
};

// A quest message from the push-notifications log. `at` is the log time in epoch milliseconds.
export type QuestEvent = {
    type: "questAccepted" | "questTurnedIn";
    taskId: string;
    at: number;
};

export type GameEvent = RaidMapLoaded | RaidEnded | QuestEvent;
