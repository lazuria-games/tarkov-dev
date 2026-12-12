import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import LabelPicker from "./LabelPicker";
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
const edit = { targetId: "q1", targetName: "Debut", position: { top: 40, left: 60 } };

function renderPicker(labels: LabelSet = set) {
    const onToggle = rs.fn();
    const onCreate = rs.fn();
    const onClose = rs.fn();
    const picker = (open: boolean) => (
        <LabelPicker
            set={labels}
            noun={noun}
            edit={open ? edit : null}
            onToggle={onToggle}
            onCreate={onCreate}
            onClose={onClose}
        />
    );
    const view = render(picker(true));
    return { onToggle, onCreate, onClose, view, picker };
}

test("names its target", () => {
    renderPicker();
    expect(screen.getByText("Groups of Debut")).toBeTruthy();
});

test("renders nothing while there is nothing to edit", () => {
    const { view, picker } = renderPicker();
    view.rerender(picker(false));
    expect(screen.queryByRole("checkbox", { name: "Kappa" })).toBeNull();
});

test("ticks labels on and off for its target", () => {
    const { onToggle } = renderPicker();
    fireEvent.click(screen.getByRole("checkbox", { name: "Kappa" }));
    expect(onToggle).toHaveBeenCalledWith("q1", "g1");
    expect((screen.getByRole("checkbox", { name: "Raid night" }) as HTMLInputElement).checked).toBe(true);
});

test("adds a new label with Enter or Add", () => {
    const { onCreate } = renderPicker();
    const field = screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Solo" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onCreate).toHaveBeenCalledWith("q1", "Solo");
    expect(field.value).toBe("");
    fireEvent.change(field, { target: { value: "Duo" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onCreate).toHaveBeenCalledWith("q1", "Duo");
});

test("says why a name is refused", () => {
    const { onCreate } = renderPicker();
    fireEvent.change(screen.getByRole("textbox", { name: "New group" }), { target: { value: "kappa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();
});

test("Escape asks to close", () => {
    const { onClose } = renderPicker();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "New group" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
});

test("a name half typed is gone at the next opening", () => {
    const { view, picker } = renderPicker();
    fireEvent.change(screen.getByRole("textbox", { name: "New group" }), { target: { value: "kappa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    view.rerender(picker(false));
    return rs
        .waitFor(() => expect(screen.queryByLabelText("New group")).toBeNull())
        .then(() => {
            view.rerender(picker(true));
            expect((screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement).value).toBe("");
            expect(screen.queryByText("That name is already in use.")).toBeNull();
        });
});

test("focuses the new-label field when there are no labels yet", () => {
    renderPicker({ labels: [], assigned: {} });
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "New group" }));
});
