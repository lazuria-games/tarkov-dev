import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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
    render(<LabelPicker set={set} noun={noun} edit={null} onToggle={rs.fn()} onCreate={rs.fn()} onClose={rs.fn()} />);
    expect(screen.queryByLabelText("New group")).toBeNull();
});

test("keeps its content while it fades out, then drops it", async () => {
    const { view, picker } = renderPicker();
    view.rerender(picker(false));
    expect(screen.getByText("Groups of Debut")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Groups of Debut")).toBeNull());
});

test("a name half typed is gone when it opens again before the fade ends", () => {
    const { view, picker } = renderPicker();
    fireEvent.change(screen.getByLabelText("New group"), { target: { value: "half" } });
    view.rerender(picker(false));
    view.rerender(picker(true));
    expect((screen.getByLabelText("New group") as HTMLInputElement).value).toBe("");
});

test("lists the labels A to Z", () => {
    renderPicker({ labels: [...set.labels].reverse(), assigned: {} });
    const names = screen.getAllByRole("checkbox").map((box) => box.closest("label")?.textContent);
    expect(names).toEqual(["Kappa", "Raid night"]);
});

test("is dark like the dialogs", () => {
    renderPicker();
    const paper = screen.getByText("Groups of Debut").closest(".MuiPopover-paper") as HTMLElement;
    expect(getComputedStyle(paper).backgroundColor).toBe("var(--color-gunmetal-dark)");
});

test("its button has the text colour of the box", () => {
    renderPicker();
    expect(screen.getByRole("button", { name: "Add" }).className).toContain("MuiButton-colorInherit");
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

test("a name half typed is gone at the next opening", async () => {
    const { view, picker } = renderPicker();
    fireEvent.change(screen.getByRole("textbox", { name: "New group" }), { target: { value: "kappa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    view.rerender(picker(false));
    await waitFor(() => expect(screen.queryByLabelText("New group")).toBeNull());
    view.rerender(picker(true));
    expect((screen.getByRole("textbox", { name: "New group" }) as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("That name is already in use.")).toBeNull();
});

test("focuses the new-label field when there are no labels yet", () => {
    renderPicker({ labels: [], assigned: {} });
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "New group" }));
});

test("a label a rule gives is ticked, locked and says why", () => {
    const onToggle = rs.fn();
    render(
        <LabelPicker
            set={set}
            noun={noun}
            edit={edit}
            locked={new Map([["g1", 'From rule "Trader: Jaeger"']])}
            onToggle={onToggle}
            onCreate={rs.fn()}
            onClose={rs.fn()}
        />,
    );
    const kappa = screen.getByRole("checkbox", { name: /Kappa/ }) as HTMLInputElement;
    expect(kappa.checked).toBe(true);
    expect(kappa.disabled).toBe(true);
    expect(screen.getByText('From rule "Trader: Jaeger"')).toBeTruthy();
    fireEvent.click(kappa);
    expect(onToggle).not.toHaveBeenCalled();
});
