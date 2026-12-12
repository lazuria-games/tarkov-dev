import { expect, test } from "@rstest/core";

import { dataState } from "./data-state";

test("loads for the first time: loading", () => {
    expect(dataState(["succeeded", "loading", "idle"], false)).toBe("loading");
});

test("all succeeded: ready", () => {
    expect(dataState(["succeeded", "succeeded", "succeeded"], false)).toBe("ready");
});

test("a refresh after the first load keeps the page ready", () => {
    expect(dataState(["succeeded", "loading", "succeeded"], true)).toBe("ready");
});

test("a failed refresh after the first load keeps the page ready", () => {
    expect(dataState(["succeeded", "failed", "succeeded"], true)).toBe("ready");
});

test("never loaded and one failed: failed", () => {
    expect(dataState(["succeeded", "failed", "loading"], false)).toBe("failed");
});
