import { expect, rs, test } from "@rstest/core";

import { addPopupControls, questPopup, syncDoneBoxes, type PopupActions } from "./pin-popup";

const quest = { id: "q1", name: "Debut" };
const objective = { id: "o1", description: "Find the package" };

const actions = (ticked: string[] = []) => ({
    isTicked: (id: string) => ticked.includes(id),
    onTick: rs.fn<PopupActions["onTick"]>(),
    onOpenQuest: rs.fn<PopupActions["onOpenQuest"]>(),
});

const doneBox = (root: HTMLElement) => root.querySelector<HTMLInputElement>("label input")!;

test("the quest's name opens its quest", () => {
    const content = document.createElement("div");
    const link = document.createElement("a");
    link.href = "/task/debut";
    link.target = "_blank";
    content.append(link);
    const calls = actions();
    addPopupControls(content, link, quest, objective, calls);

    expect(link.getAttribute("href")).toBe("#");
    expect(link.hasAttribute("target")).toBe(false);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(calls.onOpenQuest.mock.calls).toEqual([["q1"]]);
});

test("Done starts as ticked as the objective is and reports a change", () => {
    expect(doneBox(questPopup(quest, objective, "zone", actions())).checked).toBe(false);

    const calls = actions(["o1"]);
    const popup = questPopup(quest, objective, "zone", calls);
    document.body.append(popup); // a checkbox outside the page reports no change
    const box = doneBox(popup);
    expect(popup.querySelector("label")?.textContent).toBe("Done");
    expect(box.checked).toBe(true);

    box.click();
    box.click();
    expect(calls.onTick.mock.calls).toEqual([
        [quest, "o1", false],
        [quest, "o1", true],
    ]);
    popup.remove();
});

test("syncDoneBoxes follows the ticks", () => {
    const root = document.createElement("div");
    const other = { id: "o2", description: "Hand it in" };
    root.append(questPopup(quest, objective, "zone", actions(["o1"])), questPopup(quest, other, "zone", actions()));
    syncDoneBoxes(root, (id) => id === "o2");
    const boxes = [...root.querySelectorAll<HTMLInputElement>("input")];
    expect(boxes.map((box) => box.checked)).toEqual([false, true]);
});

test("an item's popup shows its name and image", () => {
    const questItem = { name: "Secure case", baseImageLink: "https://example.com/case.webp" };
    const withItem = { ...objective, questItem };
    const popup = questPopup(quest, withItem, "item", actions());
    expect(popup.querySelector("a")?.textContent).toBe("Debut");
    expect(popup.querySelector("img")?.src).toBe(questItem.baseImageLink);
    expect(popup.textContent).toContain("Secure case");
    expect(popup.textContent).not.toContain("Find the package");

    const zone = questPopup(quest, withItem, "zone", actions());
    expect(zone.textContent).toContain("- Find the package");
    expect(zone.querySelector("img")).toBeNull();
});
