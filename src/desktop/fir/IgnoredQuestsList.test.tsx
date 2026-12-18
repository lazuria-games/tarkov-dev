import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import IgnoredQuestsList from "./IgnoredQuestsList";

afterEach(cleanup);

test("lists ignored quests and restores one", () => {
    const onRestore = rs.fn();
    render(
        <IgnoredQuestsList
            ignored={["q1", "zzz"]}
            names={new Map([["q1", "Debut"]])}
            autoScroll={false}
            onRestore={onRestore}
        />,
    );
    expect(screen.getByText("Debut")).toBeTruthy();
    expect(screen.getByText("Unknown quest (zzz)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restore Unknown quest (zzz)" }));
    expect(onRestore).toHaveBeenCalledWith("zzz");
});

test("says when no quest is ignored", () => {
    render(<IgnoredQuestsList ignored={[]} names={new Map()} autoScroll={false} onRestore={rs.fn()} />);
    expect(screen.getByText("No ignored quests.")).toBeTruthy();
});

test("scrolls itself into view when asked", () => {
    const scroll = rs.fn();
    Element.prototype.scrollIntoView = scroll;
    render(<IgnoredQuestsList ignored={[]} names={new Map()} autoScroll onRestore={rs.fn()} />);
    expect(scroll).toHaveBeenCalled();
});
