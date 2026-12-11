import { expect, test } from "@rstest/core";

import { parseQuestViewerProgress } from "./import";

test("reads a Quest Viewer export", () => {
    const text = JSON.stringify({ version: 1, done: ["A", "B"], owned: { d1: 2 }, ui: { faction: "USEC" } });
    expect(parseQuestViewerProgress(text)).toEqual({ done: ["A", "B"], owned: { d1: 2 } });
});

test("rejects bad JSON", () => {
    expect(() => parseQuestViewerProgress("{ nope")).toThrow("Not a JSON file.");
});

test("rejects another file", () => {
    expect(() => parseQuestViewerProgress(JSON.stringify({ version: 1, done: [] }))).toThrow(
        "Not a Quest Viewer progress file.",
    );
});

test("rejects another version", () => {
    expect(() => parseQuestViewerProgress(JSON.stringify({ version: 3, done: [], owned: {} }))).toThrow(
        "Unsupported progress version: 3.",
    );
});

test("drops bad owned counts", () => {
    const text = JSON.stringify({ version: 1, done: ["A", 7], owned: { a: 2, b: -1, c: "x", d: 1.5 } });
    expect(parseQuestViewerProgress(text)).toEqual({ done: ["A"], owned: { a: 2 } });
});
