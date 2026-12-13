import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { photoAdded, photoFailed, photoRemoved } from "../notebook/notebookSlice";
import type { Photo } from "../notebook/types";
import { createDesktopStore } from "../store";
import PhotoMessages from "./PhotoMessages";

const photo = (n: number): Photo => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    place: { kind: "quest", questId: "q1" },
    placeName: "Debut",
    addedAt: n,
});

let store: ReturnType<typeof createDesktopStore>;
const photos = () => store.getState().notebook.data.photos;
const message = () => screen.queryByText("Photo removed");
const failure = () => screen.queryByText("Photo not added: This is not an image.");
const fail = () => act(() => void store.dispatch(photoFailed("This is not an image.")));
const remove = (n: number) => act(() => void store.dispatch(photoRemoved(photo(n).id)));
const advance = (ms: number) => act(() => void rs.advanceTimersByTime(ms));

beforeEach(() => {
    rs.useFakeTimers();
    store = createDesktopStore();
    for (const n of [1, 2, 3]) store.dispatch(photoAdded(photo(n)));
    render(
        <Provider store={store}>
            <PhotoMessages />
        </Provider>,
    );
});

afterEach(() => {
    cleanup();
    rs.useRealTimers();
});

test("Undo brings the photo back", () => {
    expect(message()).toBeNull();
    remove(2);
    expect(message()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(photos()).toEqual([photo(1), photo(2), photo(3)]);
    expect(message()).toBeNull();
});

test("the message leaves after 6 seconds", () => {
    remove(1);
    advance(4000);
    remove(2); // starts the time again
    advance(10); // a click counts as "away" only from the next moment on
    fireEvent.click(document.body);
    fireEvent.blur(window); // back to the game
    advance(5800);
    expect(message()).toBeTruthy();
    advance(300);
    expect(message()).toBeNull();
    expect(store.getState().notebook.removed).toBeNull();
    expect(photos()).toEqual([photo(3)]);
});

test("a failure shows for 6 seconds", () => {
    fail();
    expect(failure()).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    advance(5800);
    expect(failure()).toBeTruthy();
    advance(300);
    expect(failure()).toBeNull();
    expect(store.getState().notebook.failure).toBeNull();
});

test("a failure waits for the Undo to leave, then has its own 6 seconds", () => {
    remove(1);
    advance(3000);
    fail();
    expect(message()).toBeTruthy();
    expect(failure()).toBeNull();
    advance(2800);
    expect(message()).toBeTruthy();
    advance(300);
    expect(message()).toBeNull();
    advance(5000);
    expect(failure()).toBeTruthy();
    advance(1300);
    expect(failure()).toBeNull();
});

test("a removal during a failure shows its Undo at once, and the failure comes back after it", () => {
    fail();
    advance(3000);
    remove(1);
    expect(message()).toBeTruthy();
    expect(failure()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(photos()).toHaveLength(3);
    expect(failure()).toBeTruthy();
});
