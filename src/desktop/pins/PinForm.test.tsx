import { afterEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

import { addPoint, chooseShape, editDraft, finishDrawing, newDraft, withFields } from "./draft";
import PinForm from "./PinForm";
import { defaultLook, type Draft, type OwnPin } from "./types";

afterEach(cleanup);

const fresh = () => newDraft("a", "customs", { x: 0, z: 0 }, null);
const saved: OwnPin = { id: "b", map: "customs", name: "Cache", spot: { x: 1, z: 1 }, floor: null, ...defaultLook };

const drawn = (kind: "line" | "area", count: number): Draft => {
    let draft = chooseShape(fresh(), kind, 1);
    for (let n = 1; n <= count; n++) draft = addPoint(draft, { x: n * n, z: n });
    return draft;
};

// Keeps the draft, as the store does in the app.
function open(first: Draft, floors: string[] = []) {
    const calls = { save: rs.fn(), cancel: rs.fn(), remove: rs.fn() };
    const shown = { draft: first, put: (() => {}) as (draft: Draft) => void };
    function Harness() {
        const [draft, setDraft] = useState(first);
        shown.draft = draft;
        shown.put = setDraft;
        return (
            <PinForm
                draft={draft}
                floors={floors}
                newRadius={() => 42.4}
                onChange={setDraft}
                onSave={calls.save}
                onCancel={calls.cancel}
                onDelete={calls.remove}
            />
        );
    }
    render(<Harness />);
    return { ...calls, pin: () => shown.draft.pin, draft: () => shown.draft, put: (next: Draft) => shown.put(next) };
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const field = <T extends HTMLElement = HTMLInputElement>(name: string) => screen.getByLabelText<T>(name);
const click = (name: string) => fireEvent.click(button(name));
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
// "Other color" is an input.
const pressed = (name: string) => (screen.queryByRole("button", { name }) ?? field(name)).getAttribute("aria-pressed");
const hint = () => screen.getByRole("status").textContent;

test("each field changes its part of the draft", () => {
    const { pin } = open(drawn("area", 3), ["Underground"]);
    type("Name", "Sniper watches here");
    type("Group", "Hazards");
    type("Floor", "Underground");
    type("Line width", "7");
    type("Opacity", "55");
    fireEvent.click(field("Fill the area"));
    click("Light blue");
    expect(pin()).toMatchObject({
        name: "Sniper watches here",
        group: "Hazards",
        floor: "Underground",
        width: 7,
        opacity: 55,
        filled: false,
        color: "#4dd2ff",
    });
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("55%")).toBeTruthy();

    type("Group", "");
    type("Floor", "");
    expect(pin()).toMatchObject({ group: null, floor: null });
});

test("the fields show what the pin has, within their limits", () => {
    open(editDraft({ ...saved, group: "Spawns", floor: "2nd Floor" }), ["2nd Floor"]);
    expect(screen.getByRole("heading", { name: "Edit pin" })).toBeTruthy();
    expect(field("Name").value).toBe("Cache");
    expect(field("Name").maxLength).toBe(80);
    expect(field<HTMLSelectElement>("Group").value).toBe("Spawns");
    expect(field<HTMLSelectElement>("Floor").value).toBe("2nd Floor");
    const groups = [...field<HTMLSelectElement>("Group").options].map(({ text }) => text);
    expect(groups.slice(0, 3)).toEqual(["Customized", "Extracts", "Hazards"]);
    expect(groups).toHaveLength(9);
    click("Circle");
    expect([field("Line width").min, field("Line width").max]).toEqual(["1", "12"]);
    expect([field("Opacity").min, field("Opacity").max]).toEqual(["10", "100"]);
});

test("shape fields show only with a shape, and fill not for a line", () => {
    const { draft } = open(fresh());
    const look = () => [screen.queryByLabelText("Line width"), screen.queryByLabelText("Opacity")].map(Boolean);
    const fill = () => screen.queryByRole("checkbox");
    const again = () => screen.queryByRole("button", { name: "Draw again" });
    expect(pressed("None")).toBe("true");
    expect([look(), fill(), again(), hint()]).toEqual([[false, false], null, null, ""]);

    click("Line");
    expect(pressed("Line")).toBe("true");
    expect(pressed("None")).toBe("false");
    expect(look()).toEqual([true, true]);
    expect(fill()).toBeNull();
    expect(again()).toBeTruthy();
    expect(draft().drawing?.kind).toBe("line");

    click("Circle");
    expect(look()).toEqual([true, true]);
    expect(field("Fill the circle")).toBeTruthy();
    expect(again()).toBeNull();
    expect(draft().pin.shape).toEqual({ kind: "circle", radius: 42.4 });
    expect(screen.getByText("Radius: 42 m")).toBeTruthy();

    click("Area");
    expect(field("Fill the area")).toBeTruthy();
    expect(screen.queryByText(/Radius/)).toBeNull();

    click("None");
    expect([look(), fill(), again(), hint()]).toEqual([[false, false], null, null, ""]);
});

test("the hint says what to do next", () => {
    const { draft, put } = open(fresh());
    const after = "Drag a square to move a point, or a dot to add one. Right-click a square to remove it.";
    click("Line");
    expect(hint()).toBe("Click the map for each point. Double-click to finish. Backspace takes the last one back.");
    click("Area");
    expect(hint()).toBe("Click the map for each corner. Double-click to finish. Backspace takes the last one back.");
    click("Circle");
    expect(hint()).toBe("Drag the square to change the size.");
    fireEvent.click(button("Line"));
    act(() => put(finishDrawing(addPoint(draft(), { x: 5, z: 5 }))));
    expect(hint()).toBe(after);
});

test("Draw again starts the points over, and waits for a first one", () => {
    const { draft } = open(finishDrawing(drawn("area", 3)));
    expect(button("Draw again").disabled).toBe(false);
    click("Draw again");
    expect(draft().drawing).toMatchObject({ kind: "area", points: [] });
    expect(button("Draw again").disabled).toBe(true);
});

test("the floor is asked only on a map with floors", () => {
    open(fresh());
    expect(screen.queryByLabelText("Floor")).toBeNull();
    cleanup();
    open(fresh(), ["Underground", "2nd Floor"]);
    expect([...field<HTMLSelectElement>("Floor").options].map(({ text }) => text)).toEqual([
        "Ground",
        "Underground",
        "2nd Floor",
    ]);
});

test("a floor the map no longer has shows as Ground", () => {
    open(editDraft({ ...saved, floor: "Attic" }), ["Underground"]);
    expect(field<HTMLSelectElement>("Floor").selectedOptions[0].text).toBe("Ground");
});

test("another icon can be chosen, and the chosen one is marked", () => {
    const { pin } = open(fresh());
    expect(screen.queryByRole("button", { name: "Marker" })).toBeNull();
    click("Change…");
    expect(within(screen.getByRole("group", { name: "Loot" })).getByRole("button", { name: "Safe" })).toBeTruthy();
    expect(pressed("Marker")).toBe("true");
    click("Flag");
    expect(pin().icon).toBe("flag");
    // The icons close again, and the focus doesn't get lost with them.
    expect(screen.queryByRole("button", { name: "Flag" })).toBeNull();
    expect(document.activeElement).toBe(button("Change…"));
    click("Change…");
    expect([pressed("Flag"), pressed("Marker")]).toEqual(["true", "false"]);
});

test("Esc closes the icons and not the form", () => {
    open(fresh());
    click("Change…");
    // The map's editor hears keys on the document and leaves the handled ones alone.
    expect(fireEvent.keyDown(button("Flag"), { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("button", { name: "Flag" })).toBeNull();
    expect(fireEvent.keyDown(button("Change…"), { key: "Escape" })).toBe(true);
});

test("the color chosen is marked, also one that is none of the ready ones", () => {
    const { pin } = open(fresh());
    const marked = () =>
        ["Red", "Orange", "Yellow", "Green", "Light blue", "Blue", "Purple", "White", "Other color"].filter(
            (name) => pressed(name) === "true",
        );
    expect(marked()).toEqual(["Red"]);
    click("White");
    expect(marked()).toEqual(["White"]);
    fireEvent.input(field("Other color"), { target: { value: "#123456" } }); // still choosing
    expect(pin().color).toBe("#123456");
    expect(marked()).toEqual(["Other color"]);
    expect(field("Other color").value).toBe("#123456");
});

test("Save is off while the drawing has too few points", () => {
    const { draft, put, save } = open(drawn("area", 2));
    expect(button("Save").disabled).toBe(true);
    act(() => put(addPoint(draft(), { x: 9, z: 0 })));
    click("Save");
    expect(save).toHaveBeenCalledTimes(1);
});

test("Enter in the name saves, unless it can't be saved yet", () => {
    const early = open(drawn("area", 2));
    fireEvent.keyDown(field("Name"), { key: "Enter" });
    expect(early.save).not.toHaveBeenCalled();
    cleanup();
    const { save } = open(fresh());
    fireEvent.keyDown(field("Name"), { key: "a" });
    fireEvent.keyDown(field("Name"), { key: "Enter", isComposing: true }); // ends a word of an input method
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(field("Name"), { key: "Enter" });
    expect(save).toHaveBeenCalledTimes(1);
});

test("Delete is there only for a saved pin", () => {
    const { cancel } = open(fresh());
    expect(screen.getByRole("heading", { name: "New pin" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    click("Cancel");
    expect(cancel).toHaveBeenCalledTimes(1);
    cleanup();
    const { remove } = open(editDraft(saved));
    click("Delete");
    expect(remove).toHaveBeenCalledTimes(1);
});

test("the name has the focus when the form opens for a pin, and no change takes it back", () => {
    const { draft, put } = open(fresh());
    expect(document.activeElement).toBe(field("Name"));
    button("Line").focus();
    click("Line");
    act(() => put(withFields(addPoint(draft(), { x: 3, z: 3 }), { width: 9 })));
    expect(document.activeElement).toBe(button("Line"));
    click("Change…");
    act(() => put(editDraft(saved)));
    expect(document.activeElement).toBe(field("Name"));
    expect(screen.queryByRole("button", { name: "Flag" })).toBeNull();
});
