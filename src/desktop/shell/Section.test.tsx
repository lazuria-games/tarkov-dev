import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import Section from "./Section";

afterEach(cleanup);

test("hides its content when collapsed", () => {
    const onToggle = rs.fn();
    render(
        <Section title="Customs" count="3 quests" collapsed onToggle={onToggle}>
            <p>inside</p>
        </Section>,
    );
    expect(screen.queryByText("inside")).toBeNull();
    const header = screen.getByRole("button", { name: /Customs/ });
    expect(header.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(header);
    expect(onToggle).toHaveBeenCalledTimes(1);
});

test("shows its content when open", () => {
    render(
        <Section title="Customs" count="3 quests" collapsed={false} onToggle={() => {}}>
            <p>inside</p>
        </Section>,
    );
    expect(screen.getByText("inside")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Customs/ }).getAttribute("aria-expanded")).toBe("true");
});

test("a locked section is open and its header does nothing", () => {
    const onToggle = rs.fn();
    render(
        <Section title="Customs" count="3 quests" collapsed locked onToggle={onToggle}>
            <p>inside</p>
        </Section>,
    );
    expect(screen.getByText("inside")).toBeTruthy();
    const header = screen.getByRole("button", { name: /Customs/ });
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(header.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(header);
    expect(onToggle).not.toHaveBeenCalled();
});

test("an action beside the header does not open or close it", () => {
    const onToggle = rs.fn();
    const onAction = rs.fn();
    render(
        <Section
            title="Gunsmith"
            count="1 still needed"
            collapsed={false}
            onToggle={onToggle}
            action={
                <button type="button" onClick={onAction}>
                    Open Gunsmith
                </button>
            }
        >
            <p>inside</p>
        </Section>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open Gunsmith" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Gunsmith/, expanded: true })).toBeTruthy();
});
