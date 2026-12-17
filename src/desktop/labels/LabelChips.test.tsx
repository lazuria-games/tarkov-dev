import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import LabelChips from "./LabelChips";
import type { Label } from "./types";

afterEach(cleanup);

const labels: Label[] = [
    { id: "g1", name: "Kappa" },
    { id: "g2", name: "Raid night" },
];
const noun = { one: "group", many: "groups" };

function renderChips(wrap?: (node: React.ReactNode) => React.ReactNode) {
    const onEdit = rs.fn();
    const chips = (
        <LabelChips labels={labels} labelIds={["g2"]} targetId="q1" targetName="Debut" noun={noun} onEdit={onEdit} />
    );
    render(wrap ? wrap(chips) : chips);
    return { onEdit };
}

const plus = () => screen.getByRole("button", { name: "Edit groups of Debut" });

test("shows the target's labels", () => {
    renderChips();
    expect(screen.getByText("Raid night")).toBeTruthy();
    expect(screen.queryByText("Kappa")).toBeNull();
});

test("the + button asks to edit its target, with its place on screen", () => {
    const { onEdit } = renderChips();
    plus().getBoundingClientRect = () => ({ top: 10, bottom: 34, left: 50, right: 70 }) as DOMRect;
    fireEvent.click(plus());
    expect(onEdit).toHaveBeenCalledWith({ targetId: "q1", targetName: "Debut", position: { top: 34, left: 50 } });
});

test("keeps clicks and keys to itself", () => {
    const outerClick = rs.fn();
    const outerKey = rs.fn();
    renderChips((chips) => (
        <div onClick={outerClick} onKeyDown={outerKey} onKeyUp={outerKey}>
            {chips}
        </div>
    ));
    fireEvent.click(plus());
    fireEvent.keyDown(plus(), { key: " " });
    fireEvent.keyUp(plus(), { key: " " });
    expect(outerClick).not.toHaveBeenCalled();
    expect(outerKey).not.toHaveBeenCalled();
});

test("the + button has the page's text colour", () => {
    renderChips();
    expect(plus().className).toContain("MuiIconButton-colorInherit");
});

test("shows rule-made labels apart, with where they came from", () => {
    render(
        <LabelChips
            labels={labels}
            labelIds={["g2"]}
            ruleChips={[{ id: "g1", name: "Kappa", hint: 'From rule "Station level: Lavatory 3"' }]}
            targetId="q1"
            targetName="Debut"
            noun={noun}
            onEdit={rs.fn()}
        />,
    );
    const chip = screen.getByText("Kappa");
    expect(chip.className).toBe("desktop-label-chip desktop-label-chip-rule");
    expect(chip.getAttribute("title")).toBe('From rule "Station level: Lavatory 3"');
    expect(screen.getByText("Raid night").className).toBe("desktop-label-chip");
});
