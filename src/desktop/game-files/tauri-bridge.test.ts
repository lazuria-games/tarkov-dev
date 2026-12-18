import { beforeEach, expect, rs, test } from "@rstest/core";

import { importPhotos, pickProgressFile } from "./tauri-bridge";

const invoke = rs.hoisted(() => rs.fn<(...args: unknown[]) => Promise<unknown>>());
rs.mock("@tauri-apps/api/core", () => ({ invoke }));
rs.mock("@tauri-apps/api/path", () => ({}));

const ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

beforeEach(() => {
    invoke.mockReset();
});

test("a picked archive gives its photos by their ids", async () => {
    invoke.mockResolvedValue({ progress: "{}", photos: [`${ID}.webp`] });
    expect(await pickProgressFile()).toEqual({ progress: "{}", photos: [ID] });
    expect(invoke.mock.calls).toEqual([["pick_progress_file"]]);
});

test("a picked .json has no photos, and a cancelled dialog gives nothing", async () => {
    invoke.mockResolvedValue({ progress: "{}", photos: null });
    expect(await pickProgressFile()).toEqual({ progress: "{}", photos: null });
    invoke.mockResolvedValue(null);
    expect(await pickProgressFile()).toBeNull();
});

// Nothing of the file passes through the page: not its bytes, not its path.
test("importing the photos sends nothing", async () => {
    invoke.mockResolvedValue(null);
    await importPhotos();
    expect(invoke.mock.calls).toEqual([["import_photos"]]);
});
