import { afterEach, describe, expect, it } from "@rstest/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";

import type { DesktopState } from "../desktop-state";
import { useFollowRaid } from "./use-follow-raid";

type Raid = DesktopState["raid"];

let goTo: (path: string, options?: { state: unknown }) => void = () => {};

function Probe({ raid }: { raid: Raid }) {
    useFollowRaid(raid);
    const location = useLocation();
    goTo = useNavigate();
    return (
        <output data-testid="location" data-state={location.state}>
            {location.pathname}
        </output>
    );
}

function renderWith(raid: Raid) {
    const view = render(
        <MemoryRouter initialEntries={["/map/customs"]}>
            <Probe raid={raid} />
        </MemoryRouter>,
    );
    const rerender = (next: Raid) =>
        view.rerender(
            <MemoryRouter initialEntries={["/map/customs"]}>
                <Probe raid={next} />
            </MemoryRouter>,
        );
    return { rerender };
}

const location = () => screen.getByTestId("location").textContent;

afterEach(cleanup);

describe("following the raid's map", () => {
    it("moves to the map of a raid", () => {
        renderWith({ mapKey: "interchange", raw: "Interchange", at: "1", endedAt: null });
        expect(location()).toBe("/map/interchange");
    });

    it("lets the user look at another map during the same raid", () => {
        renderWith({ mapKey: "interchange", raw: "Interchange", at: "1", endedAt: null });
        act(() => goTo("/map/woods"));
        expect(location()).toBe("/map/woods");
    });

    it("moves again when a new raid starts", () => {
        const { rerender } = renderWith({ mapKey: "interchange", raw: "Interchange", at: "1", endedAt: null });
        act(() => goTo("/map/woods"));
        rerender({ mapKey: "interchange", raw: "Interchange", at: "2", endedAt: null });
        expect(location()).toBe("/map/interchange");
    });

    it("stays put when the raid ends or is rebuilt from the log", () => {
        const raid = { mapKey: "interchange", raw: "Interchange", at: "1", endedAt: null };
        const { rerender } = renderWith(raid);
        act(() => goTo("/map/woods"));
        rerender({ ...raid, endedAt: "2" });
        expect(location()).toBe("/map/woods");
        rerender({ ...raid });
        expect(location()).toBe("/map/woods");
    });

    it("a raid on the map already shown leaves that page as it is", () => {
        const { rerender } = renderWith(null);
        act(() => goTo("/map/interchange", { state: "a pin" }));
        rerender({ mapKey: "interchange", raw: "Interchange", at: "1", endedAt: null });
        expect(location()).toBe("/map/interchange");
        expect(screen.getByTestId("location").dataset.state).toBe("a pin");
        // It counts as followed.
        act(() => goTo("/map/woods"));
        expect(location()).toBe("/map/woods");
    });

    it("stays put while there is no raid", () => {
        renderWith(null);
        expect(location()).toBe("/map/customs");
    });
});
