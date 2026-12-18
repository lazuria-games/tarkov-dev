import { afterEach, expect, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";

import { initialDesktopState } from "../desktop-state";
import StatusStrip from "./StatusStrip";

afterEach(cleanup);

test("the full text is also the tooltip, for when the strip is cut off", () => {
    const state = { ...initialDesktopState, logStatus: { state: "watching" as const, session: "s" } };
    render(<StatusStrip state={state} mapName={(key) => key} quests={{ accepted: 3, unknownEvents: 2 }} />);
    const strip = screen.getByRole("status");
    expect(strip.textContent).toBe("Logs: watching · Quests: 3 accepted · 2 log events for unknown quests");
    expect(strip.getAttribute("title")).toBe(strip.textContent);
});
