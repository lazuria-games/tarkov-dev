import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import CategoryRulesEditor from "./CategoryRulesEditor";
import { type CategoryRule, ruleNames, ruleOptions } from "./rules";
import type { FirStation } from "./types";

afterEach(cleanup);

const level = (n: number) => ({ level: n, itemRequirements: [], stationLevelRequirements: [] });
const STATIONS: FirStation[] = [{ id: "lav", name: "Lavatory", levels: [level(1), level(2), level(3)] }];
const names = ruleNames([], STATIONS, []);
const options = (kind: CategoryRule["kind"]) => ruleOptions(kind, [], STATIONS, []);
const LAV2: CategoryRule = { kind: "stationLevel", id: "lav", level: 2 };

function renderEditor(rules: CategoryRule[] = [LAV2]) {
    const onAdd = rs.fn();
    const onRemove = rs.fn();
    render(
        <CategoryRulesEditor
            label={{ id: "end", name: "End game" }}
            rules={rules}
            names={names}
            options={options}
            onAdd={onAdd}
            onRemove={onRemove}
        />,
    );
    return { onAdd, onRemove };
}

const pickKind = (kind: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Add include to End game" }));
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Kind" }));
    fireEvent.click(screen.getByRole("option", { name: kind }));
};
const typeInclude = (text: string) => {
    const field = screen.getByRole("combobox", { name: "Include" });
    fireEvent.change(field, { target: { value: text } });
};

test("lists the includes and removes one", () => {
    const { onRemove } = renderEditor();
    expect(screen.getByText("Station level: Lavatory 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove Station level: Lavatory 2 from End game" }));
    expect(onRemove).toHaveBeenCalledWith(LAV2);
});

test("adds a picked include", () => {
    const { onAdd } = renderEditor();
    pickKind("Station level");
    typeInclude("Lav");
    fireEvent.click(screen.getByRole("option", { name: "Station level: Lavatory 3" }));
    expect(onAdd).toHaveBeenCalledWith({ kind: "stationLevel", id: "lav", level: 3 });
    expect(screen.queryByRole("combobox", { name: "Include" })).toBeNull();
});

test("an include already there is not offered again", () => {
    renderEditor();
    pickKind("Station level");
    typeInclude("Lav");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
        "Station level: Lavatory 1",
        "Station level: Lavatory 3",
    ]);
});

test("an include of something gone says so", () => {
    renderEditor([{ kind: "quest", id: "zzz" }]);
    expect(screen.getByText("Quest: Unknown (zzz)")).toBeTruthy();
});
