import { beforeEach, expect, rs, test } from "@rstest/core";

const { openUrl } = rs.hoisted(() => ({ openUrl: rs.fn<(url: string | URL) => Promise<void>>(async () => {}) }));
rs.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

import { openLink } from "./open-link";
import { isWebAddress } from "./web-address";

beforeEach(() => {
    openUrl.mockClear();
    openUrl.mockImplementation(async () => {});
});

test("opens web addresses only", async () => {
    await openLink("https://escapefromtarkov.fandom.com/wiki/Debut");
    await openLink("HTTP://Example.com/a b");
    await openLink("javascript:alert(1)");
    await openLink("file:///C:/Windows/win.ini");
    await openLink("not an address");
    // The Rust side wants a lowercase scheme, so the parsed form goes through.
    expect(openUrl.mock.calls.map((call) => call[0])).toEqual([
        "https://escapefromtarkov.fandom.com/wiki/Debut",
        "http://example.com/a%20b",
    ]);
    expect(isWebAddress("https://a.b")).toBe(true);
    expect(isWebAddress("mailto:a@b.c")).toBe(false);
});

test("a failure to open goes to the console", async () => {
    const error = rs.spyOn(console, "error").mockImplementation(() => {});
    openUrl.mockRejectedValue(new Error("no browser"));
    await expect(openLink("https://a.b/")).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
});
