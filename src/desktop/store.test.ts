import { expect, test } from "@rstest/core";

import websiteStore from "#src/store";
import desktopStore from "./store";

test("desktop store has every website slice", () => {
    const desktopKeys = Object.keys(desktopStore.getState());
    expect(desktopKeys).toEqual(expect.arrayContaining([...Object.keys(websiteStore.getState()), "tracker"]));
});
