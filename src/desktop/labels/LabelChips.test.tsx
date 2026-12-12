import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import LabelChips from "./LabelChips";
import type { LabelSet } from "./types";

afterEach(cleanup);

const set: LabelSet = {
    labels: [
        { id: "g1", name: "Kappa" },
        { id: "g2", name: "Raid night" },
    ],
    assigned: { q1: ["g2"] },
};
const noun = { one: "group", many: "groups" };

function renderChips(wrap?: (node: React.ReactNode) => React.ReactNode) {
    const onToggle = rs.fn();
    const onCreate = rs.fn();
    const chips = (
        <LabelChips set={set} targetId="q1" targetName="Debut" noun={noun} onToggle={onToggle} onCreate={onCreate} />
    );
    render(wrap ? wrap(chips) : chips);
    return { onToggle, onCreate };
}

const open = () => fireEvent.click(screen.getByRole("button", { name: "Edit groups of Debut" }));

test("shows the target's labels", () => {
    renderChips();
    expect(screen.getByText("Raid night")).toBeTruthy();
    expect(screen.queryByText("Kappa")).toBeNull();
});

test("ticks labels on and off", () => {
    const { onToggle } = renderChips();
    open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Kappa" }));
    expect(onToggle).toHaveBeenCalledWith("g1");
    expect((screen.getByRole("checkbox", { name: "Raid night" }) as HTMLInputElement).checked).toBe(true);
});

test("adds a new label with Enter or Add", () => {
    const { onCreate } = renderChips();
    open();
    const field = screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Solo" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onCreate).toHaveBeenCalledWith("Solo");
    expect(field.value).toBe("");
    fireEvent.change(field, { target: { value: "Duo" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onCreate).toHaveBeenCalledWith("Duo");
});

test("says why a name is refused", () => {
    const { onCreate } = renderChips();
    open();
    const field = screen.getByRole("textbox", { name: "New group" });
    fireEvent.change(field, { target: { value: "kappa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();
});

test("keeps clicks and keys to itself", () => {
    const outerClick = rs.fn();
    const outerKey = rs.fn();
    renderChips((chips) => (
        <div onClick={outerClick} onKeyDown={outerKey} onKeyUp={outerKey}>
            {chips}
        </div>
    ));
    open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Kappa" }));
    const field = screen.getByRole("textbox", { name: "New group" });
    fireEvent.keyDown(field, { key: " " });
    fireEvent.keyUp(field, { key: " " });
    expect(outerClick).not.toHaveBeenCalled();
    expect(outerKey).not.toHaveBeenCalled();
});

test("Escape closes the popover", async () => {
    renderChips();
    open();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "New group" }), { key: "Escape" });
    await rs.waitFor(() => expect(screen.queryByRole("textbox", { name: "New group" })).toBeNull());
});

test("starts clean at every opening", async () => {
    renderChips();
    open();
    const field = screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "kappa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    fireEvent.keyDown(field, { key: "Escape" });
    // By label, not by role: a closing popover is already hidden from roles while it fades out.
    await rs.waitFor(() => expect(screen.queryByLabelText("New group")).toBeNull());
    open();
    expect((screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("That name is already in use.")).toBeNull();
});

test("focuses the new-label field when there are no labels yet", () => {
    render(
        <LabelChips
            set={{ labels: [], assigned: {} }}
            targetId="q1"
            targetName="Debut"
            noun={noun}
            onToggle={rs.fn()}
            onCreate={rs.fn()}
        />,
    );
    open();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "New group" }));
});
