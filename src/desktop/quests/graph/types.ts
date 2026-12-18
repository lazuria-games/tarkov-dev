// The fields the graph reads from the store's quest objects.
export type GraphQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { id: string; name?: string };
    minPlayerLevel?: number | null;
    taskRequirements: { task: { id: string }; status: string[] }[];
    traderRequirements?: { trader: { id: string }; requirementType: string; value: number }[];
    otherRequirements?: { type: string; variableId?: string; value?: number; traders?: string[] }[];
};

// A trader's band, left to right.
export type Lane = { traderId: string; name: string; color: string };
export type QuestNode = {
    kind: "quest";
    id: string;
    traderId: string;
    name: string;
    needs: string[]; // what no line shows, ready to read: "Player level 15"
};
// "Complete N quests of this trader", as the counter of one loyalty level counts them.
export type GateNode = {
    kind: "gate";
    id: string;
    traderId: string;
    label: string;
    title: string;
    level: number | null; // null: not in GATE_LEVELS
    count: number;
};
export type GraphNode = QuestNode | GateNode;
// From what is needed to what it unlocks.
export type GraphLink = { from: string; to: string; kind: "complete" | "accept" | "fail" | "gate" };
export type QuestGraph = { lanes: Lane[]; nodes: GraphNode[]; links: GraphLink[] };

export type Point = { x: number; y: number };
export type GraphLayout = {
    positions: Map<string, Point>; // the center of each node
    bands: { traderId: string; top: number; height: number }[];
    width: number;
    height: number;
};

// The chosen quest or gate. A new object for every choice, so that choosing the same one again
// moves the camera back to it.
export type Choice = { id: string };
