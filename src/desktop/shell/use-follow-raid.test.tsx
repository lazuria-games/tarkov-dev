import { afterEach, describe, expect, it } from "@rstest/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";

import type { DesktopState } from "../desktop-state";
import { useFollowRaid } from "./use-follow-raid";

type Raid = DesktopState["raid"];

let goTo: (path: string) => void = () => {};

function Probe({ raid }: { raid: Raid }) {
    useFollowRaid(raid);
    const location = useLocation();
    goTo = useNavigate();
    return <output data-testid="location">{location.pathname}</output>;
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
        renderWith({ mapKey: "interchange", raw: "Interchange", at: "1" });
        expect(location()).toBe("/map/interchange");
    });

    it("lets the user look at another map during the same raid", () => {
        renderWith({ mapKey: "interchange", raw: "Interchange", at: "1" });
        act(() => goTo("/map/woods"));
        expect(location()).toBe("/map/woods");
    });

    it("moves again when a new raid starts", () => {
        const { rerender } = renderWith({ mapKey: "interchange", raw: "Interchange", at: "1" });
        act(() => goTo("/map/woods"));
        rerender({ mapKey: "interchange", raw: "Interchange", at: "2" });
        expect(location()).toBe("/map/interchange");
    });

    it("stays put while there is no raid", () => {
        renderWith(null);
        expect(location()).toBe("/map/customs");
    });
});
