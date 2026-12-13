import "./focus-pins.css";

export type PopupQuest = { id: string; name: string };
export type PopupObjective = {
    id: string;
    description: string;
    questItem?: { name: string; baseImageLink?: string } | null;
};
export type PopupActions = {
    isTicked: (objectiveId: string) => boolean;
    onTick: (quest: PopupQuest, objectiveId: string, ticked: boolean) => void;
    onOpenQuest: (questId: string) => void;
};

type QuestObjective = { quest: PopupQuest; objective: PopupObjective };

// What each popup's content is about. Quest pins have nothing else that names their objective.
const objectives = new WeakMap<HTMLElement, QuestObjective>();

export const popupObjective = (content: HTMLElement): QuestObjective | undefined => objectives.get(content);

// Makes the quest's link open the Quests tab and adds the "Done" checkbox.
export function addPopupControls(
    content: HTMLElement,
    link: HTMLAnchorElement,
    quest: PopupQuest,
    objective: PopupObjective,
    actions: PopupActions,
): void {
    objectives.set(content, { quest, objective });

    // The page's link leads to a website page the app doesn't have.
    link.setAttribute("href", "#");
    link.removeAttribute("target");
    link.addEventListener("click", (event) => {
        event.preventDefault();
        actions.onOpenQuest(quest.id);
    });

    const box = document.createElement("input");
    box.type = "checkbox";
    box.dataset.objectiveId = objective.id;
    box.checked = actions.isTicked(objective.id);
    box.addEventListener("change", () => actions.onTick(quest, objective.id, box.checked));
    const label = document.createElement("label");
    label.className = "desktop-pin-done";
    label.append(box, "Done");
    content.append(label);
}

// A whole popup, for the app's own pins: the quest's link, the item's image and name or the
// objective's text, and the controls.
export function questPopup(
    quest: PopupQuest,
    objective: PopupObjective,
    kind: "item" | "zone",
    actions: PopupActions,
): HTMLElement {
    const content = document.createElement("div");
    const link = document.createElement("a");
    link.textContent = quest.name;
    const text = document.createElement("div");
    content.append(link, text);

    const item = kind === "item" ? objective.questItem : null;
    if (item) {
        if (item.baseImageLink) {
            const image = document.createElement("img");
            image.className = "popup-item"; // the map page's style
            image.src = item.baseImageLink;
            image.alt = "";
            text.append(image);
        }
        text.append(item.name);
    } else {
        text.textContent = `- ${objective.description}`;
    }

    addPopupControls(content, link, quest, objective, actions);
    return content;
}

// Sets every "Done" box under `root` from `isTicked`.
export function syncDoneBoxes(root: ParentNode, isTicked: (objectiveId: string) => boolean): void {
    for (const box of root.querySelectorAll<HTMLInputElement>("input[data-objective-id]")) {
        box.checked = isTicked(box.dataset.objectiveId!);
    }
}
