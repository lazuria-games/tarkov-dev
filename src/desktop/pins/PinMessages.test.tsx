import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { createDesktopStore } from "../store";
import PinMessages from "./PinMessages";
import { pinDeleted, pinsLoaded } from "./pinsSlice";
import { defaultLook, type OwnPin } from "./types";

const pin = (id: string): OwnPin => ({
    id,
    map: "customs",
    name: `Pin ${id}`,
    spot: { x: 0, z: 0 },
    floor: null,
    ...defaultLook,
});

let store: ReturnType<typeof createDesktopStore>;
const ids = () => store.getState().pins.data.map(({ id }) => id);
const message = () => screen.queryByText("Pin deleted");
const remove = (id: string) => act(() => void store.dispatch(pinDeleted(id)));
const advance = (ms: number) => act(() => void rs.advanceTimersByTime(ms));

beforeEach(() => {
    rs.useFakeTimers();
    store = createDesktopStore();
    store.dispatch(pinsLoaded(["1", "2", "3"].map(pin)));
    render(
        <Provider store={store}>
            <PinMessages />
        </Provider>,
    );
});

afterEach(() => {
    cleanup();
    rs.useRealTimers();
});

test("Undo brings the pin back", () => {
    expect(message()).toBeNull();
    remove("2");
    expect(ids()).toEqual(["1", "3"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(ids().sort()).toEqual(["1", "2", "3"]);
    expect(message()).toBeNull();
});

test("Pin deleted offers Undo for 6 seconds, another one starts the time again", () => {
    remove("1");
    advance(4000);
    remove("2");
    advance(10); // a click counts as "away" only from the next moment on
    fireEvent.click(document.body);
    fireEvent.blur(window); // back to the game
    advance(5800);
    expect(message()).toBeTruthy();
    advance(300);
    expect(message()).toBeNull();
    expect(store.getState().pins.removed).toBeNull();
    expect(ids()).toEqual(["3"]);
});
