import { describe, expect, it } from "@rstest/core";
import {
    capitalize,
    createLabel,
    deleteLabel,
    labelNameError,
    labelsOf,
    renameLabel,
    sanitizeLabelSet,
    sortedLabels,
    toggleLabel,
} from "./labels";
import { emptyLabelSet, type LabelSet } from "./types";

const base: LabelSet = {
    labels: [
        { id: "g1", name: "Kappa" },
        { id: "g2", name: "Raid night" },
    ],
    assigned: { q1: ["g1", "g2"], q2: ["g2"] },
};

describe("labels", () => {
    it("creates a label with its name trimmed", () => {
        expect(createLabel(emptyLabelSet, "g9", "  Solo ").labels).toEqual([{ id: "g9", name: "Solo" }]);
    });

    it("refuses blank and repeated names", () => {
        expect(labelNameError(base, "  ")).toBe("Enter a name.");
        expect(labelNameError(base, "kappa")).toBe("That name is already in use.");
        expect(labelNameError(base, "x".repeat(41))).toBe("Use at most 40 characters.");
        expect(labelNameError(base, "Solo")).toBeNull();
        expect(createLabel(base, "g9", " KAPPA ")).toBe(base);
    });

    it("a label can be renamed to its own name in another case", () => {
        expect(renameLabel(base, "g1", "KAPPA").labels[0]).toEqual({ id: "g1", name: "KAPPA" });
        expect(renameLabel(base, "g1", "raid night")).toBe(base);
    });

    it("deleting a label takes it off every target", () => {
        const next = deleteLabel(base, "g2");
        expect(next.labels).toEqual([{ id: "g1", name: "Kappa" }]);
        expect(next.assigned).toEqual({ q1: ["g1"] });
        expect("q2" in next.assigned).toBe(false);
        expect(base.assigned.q2).toEqual(["g2"]);
    });

    it("toggles a label on and off", () => {
        expect(toggleLabel(base, "q2", "g1").assigned.q2).toEqual(["g2", "g1"]);
        expect("q2" in toggleLabel(base, "q2", "g2").assigned).toBe(false);
        expect(toggleLabel(base, "q2", "gx")).toBe(base);
    });

    it("lists a target's labels A to Z", () => {
        expect(labelsOf(base.labels, ["g2", "g1"]).map((label) => label.name)).toEqual(["Kappa", "Raid night"]);
        expect(labelsOf(base.labels, undefined)).toEqual([]);
    });

    it("sorts labels A to Z, ignoring case, without touching the list it gets", () => {
        const labels = [
            { id: "1", name: "solo" },
            { id: "2", name: "Zeta" },
            { id: "3", name: "Kappa" },
        ];
        expect(sortedLabels(labels).map((label) => label.name)).toEqual(["Kappa", "solo", "Zeta"]);
        expect(labels[0].name).toBe("solo");
    });

    it("capitalizes a text", () => {
        expect(capitalize("new group")).toBe("New group");
    });

    it("drops damaged labels", () => {
        const raw = {
            labels: [
                { id: "g1", name: " Kappa " },
                { id: "g1", name: "Other" },
                { id: 3, name: "x" },
                { id: "g3", name: " " },
                { id: "g4", name: "kappa" },
            ],
            assigned: { q1: ["g1", "g1", "gx"], q2: ["gx"], q3: "g1" },
        };
        expect(sanitizeLabelSet(raw)).toEqual({
            labels: [{ id: "g1", name: "Kappa" }],
            assigned: { q1: ["g1"] },
        });
        expect(sanitizeLabelSet("x")).toEqual(emptyLabelSet);
    });
});
