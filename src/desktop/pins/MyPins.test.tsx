import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import MyPins from "./MyPins";
import { defaultLook, type OwnPin } from "./types";

afterEach(cleanup);

const pin = (id: string, name: string): OwnPin => ({
    id,
    map: "customs",
    name,
    spot: { x: 0, z: 0 },
    floor: null,
    ...defaultLook,
});

function open(pins: OwnPin[], { asking = false, canMake = true, copying = null as string | null } = {}) {
    const calls = { onNew: rs.fn(), onGiveUp: rs.fn(), onGoTo: rs.fn(), onEdit: rs.fn(), onCopy: rs.fn() };
    render(<MyPins pins={pins} asking={asking} copying={copying} canMake={canMake} {...calls} />);
    return calls;
}

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const EMPTY = "No pins of your own on this map.";

test("the list is A→Z, and its buttons report the pin", () => {
    const pins = [pin("3", "Sniper"), pin("2", "cache"), pin("1", "Route"), pin("0", "Sniper")];
    const { onGoTo, onEdit, onCopy } = open(pins);
    const names = screen
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(names).toEqual([
        "+ New pin",
        ...["cache", "Route", "Sniper", "Sniper"].flatMap((name) => [name, `Edit ${name}`, `Copy ${name}`]),
    ]);
    for (const button of screen.getAllByRole("button", { name: "Sniper" })) fireEvent.click(button);
    expect(onGoTo.mock.calls).toEqual([["0"], ["3"]]);
    click("Edit Route");
    expect(onEdit.mock.calls).toEqual([["1"]]);
    click("Copy cache");
    expect(onCopy.mock.calls).toEqual([["2"]]);
    expect(screen.queryByText(EMPTY)).toBeNull();
});

test("numbers in names are sorted as numbers", () => {
    open([pin("1", "Stash 10"), pin("2", "Stash 2"), pin("3", "Stash 1")]);
    const names = screen.getAllByRole("button", { name: /^Stash/ }).map((button) => button.textContent);
    expect(names).toEqual(["Stash 1", "Stash 2", "Stash 10"]);
});

test("a sign is in its pin's color", () => {
    open([{ ...pin("1", "Route"), icon: "run", color: "#4dd2ff" }]);
    const row = screen.getByRole("button", { name: "Route" });
    expect(row.querySelector("path")?.getAttribute("fill")).toBe("#4dd2ff");
});

test("without pins the list says so, and one can be made", () => {
    const { onNew } = open([]);
    expect(screen.getByText(EMPTY)).toBeTruthy();
    click("+ New pin");
    expect(onNew).toHaveBeenCalledTimes(1);
});

test("while asking for a place the list says so and can give up", () => {
    const { onGiveUp } = open([pin("1", "Route")], { asking: true });
    expect(screen.getByText("Click the map where the pin goes.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "+ New pin" })).toBeNull();
    expect(screen.getByRole("button", { name: "Route" })).toBeTruthy();
    click("Cancel");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
});

test("no pin can be made or copied before the map is there", () => {
    const { onNew, onCopy } = open([pin("1", "Route")], { canMake: false });
    click("+ New pin");
    click("Copy Route");
    expect(onNew).not.toHaveBeenCalled();
    expect(onCopy).not.toHaveBeenCalled();
});

test("while the place of a copy is asked for the list says of what, and nothing else is copied", () => {
    const { onCopy, onGiveUp } = open([pin("1", "Route"), pin("2", "Cache")], { asking: true, copying: "Route" });
    expect(screen.getByText("Click the map where the copy of Route goes.")).toBeTruthy();
    click("Copy Cache");
    expect(onCopy).not.toHaveBeenCalled();
    click("Cancel");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
});
