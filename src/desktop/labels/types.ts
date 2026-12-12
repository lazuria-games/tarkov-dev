export type Label = { id: string; name: string };

// Labels the player made, and the labels of each target (a quest id, an item id or a FIR row key).
export type LabelSet = { labels: Label[]; assigned: Record<string, string[]> };
export const emptyLabelSet: LabelSet = { labels: [], assigned: {} };
