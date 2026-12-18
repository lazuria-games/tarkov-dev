import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, describe, expect, it } from "@rstest/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation, useNavigate } from "react-router";

import settingsReducer, { setPlayerPosition } from "#src/features/settings/settingsSlice";
import type { DesktopState } from "../desktop-state";
import { positionReducer } from "./positionSlice";
import type { ScreenshotFile } from "./types";
import { type ScreenshotInfo, usePlayerPosition } from "./use-player-position";

type Props = { raid: DesktopState["raid"]; lastUnknownMap?: string | null; files?: ScreenshotFile[] };

const RAID_AT = "2026-12-11T22:45:22.000";
const start = Date.parse(RAID_AT);
const customs = { mapKey: "customs", raw: "bigmap", at: RAID_AT, endedAt: null };

// A valid name at position x, 0, 0 facing 0 degrees, taken `seconds` into the raid.
const shot = (x: number, seconds: number): ScreenshotFile => ({
    name: `2026-12-11[22-50]_${x}.00, 0.00, 0.00_0.0, 0.0, 0.0, 1.0 (0).png`,
    modified: start + seconds * 1000,
});
const arrow = (map: string, x: number) => ({ map, position: { x, y: 0, z: 0 }, rotation: 0 });

const newStore = () => configureStore({ reducer: { settings: settingsReducer, position: positionReducer } });
let store: ReturnType<typeof newStore>;
let actions: string[];
let info: ScreenshotInfo;
let goTo: (path: string, options?: { state: unknown }) => void = () => {};

function Probe({ raid, lastUnknownMap = null, files = [] }: Props) {
    info = usePlayerPosition(raid, lastUnknownMap, files);
    const location = useLocation();
    goTo = useNavigate();
    return (
        <output data-testid="location" data-state={location.state}>
            {location.pathname}
        </output>
    );
}

const tree = (props: Props) => (
    <Provider store={store}>
        <MemoryRouter initialEntries={["/quests"]}>
            <Probe {...props} />
        </MemoryRouter>
    </Provider>
);

function renderWith(props: Props) {
    const view = render(tree(props));
    return { rerender: (next: Props) => view.rerender(tree(next)) };
}

const location = () => screen.getByTestId("location").textContent;
const playerPosition = () => store.getState().settings.playerPosition;
const trail = () => store.getState().position.trail;

beforeEach(() => {
    localStorage.clear();
    store = newStore();
    actions = [];
    const { dispatch } = store;
    store.dispatch = ((action: Parameters<typeof dispatch>[0]) => {
        actions.push(action.type);
        return dispatch(action);
    }) as typeof dispatch;
});
afterEach(cleanup);

describe("the player's position from screenshots", () => {
    it("a new screenshot sets the arrow, the trail and the map", () => {
        const { rerender } = renderWith({ raid: customs });
        expect(location()).toBe("/quests");
        rerender({ raid: customs, files: [shot(1, 10)] });
        expect(playerPosition()).toEqual(arrow("customs", 1));
        expect(trail()?.map).toBe("customs");
        expect(trail()?.points.map((point) => point.position.x)).toEqual([1]);
        expect(location()).toBe("/map/customs");
        expect(info).toEqual({ last: start + 10_000, withoutPosition: 0 });
    });

    it("a screenshot on the map already shown moves the arrow and leaves that page as it is", () => {
        const { rerender } = renderWith({ raid: customs, files: [shot(1, 10)] });
        act(() => goTo("/map/customs", { state: "a pin" }));
        rerender({ raid: customs, files: [shot(1, 10), shot(2, 20)] });
        expect(playerPosition()).toEqual(arrow("customs", 2));
        expect(screen.getByTestId("location").dataset.state).toBe("a pin");
        // It counts as followed.
        act(() => goTo("/map/woods"));
        expect(location()).toBe("/map/woods");
    });

    it("existing screenshots of the raid rebuild the trail", () => {
        renderWith({ raid: customs, files: [shot(1, 10), shot(2, 20), shot(3, 30)] });
        expect(trail()?.points.map((point) => point.position.x)).toEqual([1, 2, 3]);
        expect(playerPosition()).toEqual(arrow("customs", 3));
    });

    it("a leftover arrow is cleared at start", () => {
        store.dispatch(setPlayerPosition(arrow("woods", 9)));
        renderWith({ raid: null });
        expect(playerPosition()).toBeNull();
        expect(trail()).toBeNull();
        expect(location()).toBe("/quests");
    });

    it("the next raid clears the arrow and the trail", () => {
        const files = [shot(1, 10)];
        const { rerender } = renderWith({ raid: customs, files });
        expect(playerPosition()).not.toBeNull();
        rerender({ raid: { ...customs, at: "2026-12-11T23:30:00.000" }, files });
        expect(playerPosition()).toBeNull();
        expect(trail()).toBeNull();
        expect(info).toEqual({ last: null, withoutPosition: 0 });
    });

    it("an unknown map draws nothing", () => {
        const { rerender } = renderWith({ raid: customs, files: [shot(1, 10)] });
        act(() => goTo("/map/woods"));
        rerender({ raid: customs, lastUnknownMap: "new_map", files: [shot(1, 10), shot(2, 20)] });
        expect(playerPosition()).toBeNull();
        expect(trail()).toBeNull();
        expect(location()).toBe("/map/woods");
    });

    it("the same screenshot never navigates twice", () => {
        const { rerender } = renderWith({ raid: customs, files: [shot(1, 10)] });
        act(() => goTo("/map/woods"));
        // Equal, but rebuilt: a log replay makes a new raid object, a new follower a new list.
        rerender({ raid: { ...customs }, files: [shot(1, 10)] });
        expect(location()).toBe("/map/woods");
        // The list is empty for a moment when the folder changes and changes back.
        rerender({ raid: customs, files: [] });
        expect(playerPosition()).toBeNull();
        rerender({ raid: customs, files: [shot(1, 10)] });
        expect(playerPosition()).toEqual(arrow("customs", 1));
        expect(location()).toBe("/map/woods");
    });

    it("deleting the last screenshot moves the arrow back without navigating", () => {
        const { rerender } = renderWith({ raid: customs, files: [shot(1, 10), shot(2, 20)] });
        act(() => goTo("/map/woods"));
        rerender({ raid: customs, files: [shot(1, 10)] });
        expect(playerPosition()).toEqual(arrow("customs", 1));
        expect(location()).toBe("/map/woods");
    });

    it("the arrow follows a raid that reaches the app after its first screenshot", () => {
        const files = [shot(1, 10)];
        const { rerender } = renderWith({ raid: customs, files });
        rerender({ raid: { mapKey: "woods", raw: "Woods", at: "2026-12-11T22:45:30.000", endedAt: null }, files });
        expect(playerPosition()).toEqual(arrow("woods", 1));
        expect(trail()?.map).toBe("woods");
    });

    it("the finished raid's drawing stays and later screenshots change nothing", () => {
        const files = [shot(1, 10), shot(2, 20)];
        const { rerender } = renderWith({ raid: customs, files });
        act(() => goTo("/map/woods"));
        actions.length = 0;
        const ended = { ...customs, endedAt: "2026-12-11T22:46:00.000" };
        rerender({ raid: ended, files });
        rerender({ raid: ended, files: [...files, shot(3, 60)] });
        expect(actions).toEqual([]);
        expect(playerPosition()).toEqual(arrow("customs", 2));
        expect(trail()?.points.map((point) => point.position.x)).toEqual([1, 2]);
        expect(location()).toBe("/map/woods");
        expect(info).toEqual({ last: start + 20_000, withoutPosition: 0 });
    });

    it("renders without a change dispatch nothing", () => {
        const { rerender } = renderWith({ raid: customs, files: [shot(1, 10)] });
        actions.length = 0;
        rerender({ raid: { ...customs }, files: [shot(1, 10)] });
        rerender({ raid: customs, files: [shot(1, 10), { name: "menu.png", modified: start + 20_000 }] });
        expect(actions).toEqual([]);
        expect(info.withoutPosition).toBe(1);
    });
});
