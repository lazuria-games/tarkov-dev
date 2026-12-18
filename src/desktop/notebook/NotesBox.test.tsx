import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";

import { createDesktopStore } from "../store";
import NotesBox from "./NotesBox";
import { notebookLoaded, noteSet } from "./notebookSlice";

const { openUrl } = rs.hoisted(() => ({ openUrl: rs.fn<(url: string | URL) => Promise<void>>(async () => {}) }));
rs.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

beforeEach(() => openUrl.mockClear());
afterEach(cleanup);

function setup(note?: string) {
    const store = createDesktopStore();
    if (note !== undefined) {
        store.dispatch(noteSet({ questId: "q1", text: note }));
    }
    render(
        <Provider store={store}>
            <NotesBox questId="q1" />
        </Provider>,
    );
    return store;
}

const saved = (store: ReturnType<typeof setup>) => store.getState().notebook.data.notes.q1;

test("what is typed is saved before Done", () => {
    const store = setup();
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    const box = screen.getByRole("textbox", { name: "Notes" });
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: "bring " } });
    expect(saved(store)).toBe("bring ");
    expect((screen.getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement).value).toBe("bring ");
    fireEvent.change(box, { target: { value: "bring salewa" } });
    expect(saved(store)).toBe("bring salewa");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("bring salewa")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
});

test("an emptied note goes back to Add note", () => {
    const store = setup("old");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const box = screen.getByRole("textbox", { name: "Notes" });
    fireEvent.change(box, { target: { value: "" } });
    // Still open while editing: closing between letters would lose the next one.
    expect(screen.getByRole("textbox", { name: "Notes" })).toBeTruthy();
    expect(saved(store)).toBeUndefined();
    fireEvent.change(box, { target: { value: " " } });
    expect(screen.getByRole("textbox", { name: "Notes" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement).value).toBe(" ");
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: "Add note" })).toBeTruthy();
    expect(screen.queryByText("Notes")).toBeNull();
});

test("shows headings, lists, checklists, tables and links", () => {
    setup(
        [
            "# Big",
            "- one",
            "- two",
            "",
            "- [x] done thing",
            "- [ ] open thing",
            "",
            "| a | b |",
            "|---|---|",
            "| 1 | 2 |",
            "",
            "[the wiki](https://example.com/x)",
        ].join("\n"),
    );
    expect(screen.getByRole("heading", { name: "Notes" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Big" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByRole("checkbox").length).toBe(2);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("link", { name: "the wiki" })).toBeTruthy();
});

test("HTML shows as text", () => {
    const store = createDesktopStore();
    store.dispatch(noteSet({ questId: "q1", text: "<img src=x onerror=alert(1)>" }));
    const view = render(
        <Provider store={store}>
            <NotesBox questId="q1" />
        </Provider>,
    );
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.getByText(/onerror=alert/)).toBeTruthy();
});

test("only web links open", () => {
    setup("[web](https://example.com/a) [bad](javascript:alert(1)) [file](file:///C:/x)");
    fireEvent.click(screen.getByRole("link", { name: "web" }));
    expect(openUrl).toHaveBeenCalledTimes(1);
    expect(openUrl).toHaveBeenCalledWith("https://example.com/a");
    expect(screen.queryByRole("link", { name: "bad" })).toBeNull();
    expect(screen.queryByRole("link", { name: "file" })).toBeNull();
    expect(screen.getByText("bad")).toBeTruthy();
    expect(screen.getByText("file")).toBeTruthy();
});

test("an image tells its site nothing", () => {
    const store = createDesktopStore();
    store.dispatch(noteSet({ questId: "q1", text: "![pic](https://example.com/p.png)" }));
    const view = render(
        <Provider store={store}>
            <NotesBox questId="q1" />
        </Provider>,
    );
    const image = view.container.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(image.getAttribute("src")).toBe("https://example.com/p.png");
});

test("a middle click on a link opens it the same way, a right click does nothing", () => {
    setup("[web](https://example.com/a)");
    const link = screen.getByRole("link", { name: "web" });
    expect(fireEvent(link, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 2 }))).toBe(true);
    expect(openUrl).not.toHaveBeenCalled();
    // fireEvent returns false when the default was prevented: no window of the app's own.
    expect(fireEvent(link, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }))).toBe(false);
    expect(openUrl).toHaveBeenCalledWith("https://example.com/a");
});

test("progress replaced while editing drops the draft; typing never closes the box", () => {
    const store = setup("mine");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    const box = screen.getByRole("textbox", { name: "Notes" });
    for (const text of ["mine!", "", " ", "x"]) {
        fireEvent.change(box, { target: { value: text } });
        expect(screen.getByRole("textbox", { name: "Notes" })).toBeTruthy();
    }
    act(() => {
        store.dispatch(notebookLoaded({ notes: { q1: "imported" }, photos: [] }));
    });
    expect(screen.queryByRole("textbox", { name: "Notes" })).toBeNull();
    expect(screen.getByText("imported")).toBeTruthy();
    expect(saved(store)).toBe("imported");
});

test("a note that can't be formatted shows as it was typed, and can be put right", () => {
    const error = rs.spyOn(console, "error").mockImplementation(() => {});
    const store = setup(">".repeat(5000) + " too deep");
    expect(screen.getByText(/too deep$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "**fine**" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("fine").tagName).toBe("STRONG");
    expect(saved(store)).toBe("**fine**");
    error.mockRestore();
});
