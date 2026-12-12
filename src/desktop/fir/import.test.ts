import { expect, test } from "@rstest/core";

import { parseHideoutViewerProgress } from "./import";

test("reads a Hideout Viewer export", () => {
    const text = '{"version":1,"built":{"gen":1},"owned":{"gen-1-0":2,"x":0},"ui":{}}';
    expect(parseHideoutViewerProgress(text)).toEqual({ built: { gen: 1 }, owned: { "gen-1-0": 2 } });
});

test("rejects bad JSON", () => {
    expect(() => parseHideoutViewerProgress("nope")).toThrow("Not a JSON file.");
});

test("rejects a Quest Viewer file", () => {
    expect(() => parseHideoutViewerProgress('{"version":1,"done":[],"owned":{}}')).toThrow(
        "Not a Hideout Viewer progress file.",
    );
});

test("rejects another version", () => {
    expect(() => parseHideoutViewerProgress('{"version":2,"built":{},"owned":{}}')).toThrow(
        "Unsupported progress version: 2.",
    );
});
