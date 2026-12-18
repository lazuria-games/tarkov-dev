import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import ManageLabelsDialog from "./ManageLabelsDialog";
import type { LabelSet } from "./types";

afterEach(cleanup);

const set: LabelSet = {
    labels: [
        { id: "g1", name: "Kappa" },
        { id: "g2", name: "Raid night" },
        { id: "g3", name: "Solo" },
    ],
    assigned: { q1: ["g2"], q2: ["g2", "g3"] },
};

function renderDialog(overrides: Partial<Parameters<typeof ManageLabelsDialog>[0]> = {}) {
    const props = {
        set,
        title: "Manage groups",
        noun: { one: "group", many: "groups" },
        targets: { one: "quest", many: "quests" },
        onCreate: rs.fn(),
        onRename: rs.fn(),
        onDelete: rs.fn(),
        onClose: rs.fn(),
        ...overrides,
    };
    render(<ManageLabelsDialog {...props} />);
    return props;
}

test("renames a label", () => {
    const props = renderDialog();
    const field = screen.getByRole("textbox", { name: "Name of Kappa" }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Kappa run" } });
    fireEvent.blur(field);
    expect(props.onRename).toHaveBeenCalledWith("g1", "Kappa run");

    fireEvent.change(field, { target: { value: "solo" } });
    fireEvent.blur(field);
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    expect(props.onRename).toHaveBeenCalledTimes(1);
    expect(field.value).toBe("Kappa");
});

test("asks before deleting", () => {
    const props = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete Raid night" }));
    expect(screen.getByText('Delete "Raid night"? It is on 2 quests. The quests stay.')).toBeTruthy();
    expect(props.onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(screen.queryByText(/The quests stay/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete Raid night" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete group" }));
    expect(props.onDelete).toHaveBeenCalledWith("g2");
});

test("uses the singular and the empty form", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete Solo" }));
    expect(screen.getByText('Delete "Solo"? It is on 1 quest. The quest stays.')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Kappa" }));
    expect(screen.getByText('Delete "Kappa"? It is on no quests.')).toBeTruthy();
});

test("creates a label", () => {
    const props = renderDialog();
    const field = screen.getByRole("textbox", { name: "New group" });
    fireEvent.change(field, { target: { value: "Duo" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(props.onCreate).toHaveBeenCalledWith("Duo");
});

test("says so when there are none", () => {
    renderDialog({ set: { labels: [], assigned: {} } });
    expect(screen.getByText("No groups yet.")).toBeTruthy();
});

test("the rename error clears when typing again", () => {
    renderDialog();
    const field = screen.getByRole("textbox", { name: "Name of Kappa" });
    fireEvent.change(field, { target: { value: "solo" } });
    fireEvent.blur(field);
    expect(screen.getByText("That name is already in use.")).toBeTruthy();
    fireEvent.change(field, { target: { value: "Kappa 2" } });
    expect(screen.queryByText("That name is already in use.")).toBeNull();
});

test("the delete question sits in the row of its label", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete Raid night" }));
    const row = screen.getByText(/Delete "Raid night"\?/).closest(".desktop-label-row");
    expect(row).not.toBeNull();
    expect(row?.contains(screen.getByRole("button", { name: "Delete group" }))).toBe(true);
});

test("Enter in the new field adds without submitting", () => {
    const props = renderDialog();
    const field = screen.getByRole("textbox", { name: "New group" });
    fireEvent.change(field, { target: { value: "Duo" } });
    expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(false);
    expect(props.onCreate).toHaveBeenCalledWith("Duo");
});

test("lists the labels A to Z", () => {
    renderDialog({ set: { ...set, labels: [...set.labels].reverse() } });
    const names = screen
        .getAllByRole("textbox", { name: /^Name of/ })
        .map((field) => (field as HTMLInputElement).value);
    expect(names).toEqual(["Kappa", "Raid night", "Solo"]);
});

test("its plain buttons have the dialog's text colour; Delete stays red", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete Solo" }));
    for (const name of ["Add", "Keep", "Close"]) {
        expect(screen.getByRole("button", { name }).className).toContain("MuiButton-colorInherit");
    }
    expect(screen.getByRole("button", { name: "Delete Solo" }).className).toContain("MuiButton-colorError");
});

// A rename is saved on blur, so a row that moved at once would slip away from under the next click.
test("rows stay in place while the dialog is open, new labels go last", () => {
    const props = {
        title: "Manage groups",
        noun: { one: "group", many: "groups" },
        targets: { one: "quest", many: "quests" },
        onCreate: rs.fn(),
        onRename: rs.fn(),
        onDelete: rs.fn(),
        onClose: rs.fn(),
    };
    const names = () =>
        screen.getAllByRole("button", { name: /^Delete / }).map((button) => button.getAttribute("aria-label"));
    const { rerender } = render(<ManageLabelsDialog {...props} set={set} />);
    const [kappa, ...others] = set.labels;
    const labels = [{ ...kappa, name: "Zed" }, ...others, { id: "g4", name: "Duo" }];
    rerender(<ManageLabelsDialog {...props} set={{ ...set, labels }} />);
    expect(names()).toEqual(["Delete Zed", "Delete Raid night", "Delete Solo", "Delete Duo"]);
});

test("shows extra content under each label and after the list", () => {
    renderDialog({
        renderExtra: (label) => <p>{`Rules of ${label.name}`}</p>,
        children: <p>Ignored quests</p>,
    });
    for (const name of ["Kappa", "Raid night", "Solo"]) expect(screen.getByText(`Rules of ${name}`)).toBeTruthy();
    expect(screen.getByText("Ignored quests")).toBeTruthy();
});
