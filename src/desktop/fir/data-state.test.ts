import { expect, test } from "@rstest/core";

import { dataState } from "./data-state";

const loaded = { status: "succeeded", hasData: true } as const;

test("nothing yet and still fetching: loading", () => {
    expect(dataState([loaded, { status: "loading", hasData: false }])).toBe("loading");
    expect(dataState([loaded, { status: "idle", hasData: false }])).toBe("loading");
});

test("all succeeded: ready, even when one came back empty", () => {
    expect(dataState([loaded, { status: "succeeded", hasData: false }])).toBe("ready");
});

test("a running or failed refresh keeps the data it already has", () => {
    expect(dataState([loaded, { status: "loading", hasData: true }])).toBe("ready");
    expect(dataState([loaded, { status: "failed", hasData: true }])).toBe("ready");
});

test("no data and a failed fetch: failed", () => {
    expect(
        dataState([
            { status: "loading", hasData: false },
            { status: "failed", hasData: false },
        ]),
    ).toBe("failed");
});

test("a failed refresh of something already loaded doesn't turn the first load of the rest into a failure", () => {
    expect(
        dataState([
            { status: "failed", hasData: true },
            { status: "loading", hasData: false },
        ]),
    ).toBe("loading");
});
