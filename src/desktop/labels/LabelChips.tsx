import { type SyntheticEvent, memo } from "react";
import { IconButton } from "@mui/material";

import { labelsOf, sortedLabels } from "./labels";
import type { Label } from "./types";

import "./labels.css";

// What a label is called: "group"/"groups" or "category"/"categories".
export type LabelNoun = { one: string; many: string };

// Where the page should open its picker: under the "+" button, in screen coordinates.
export type LabelEdit = { targetId: string; targetName: string; position: { top: number; left: number } };

type Props = {
    // Only this target's ids, not the whole set: a change to another target then leaves this one alone.
    labels: Label[];
    labelIds: string[] | undefined;
    // Labels a rule gives the target, shown apart; `hint` says which rule.
    ruleChips?: { id: string; name: string; hint: string }[];
    targetId: string;
    targetName: string;
    noun: LabelNoun;
    onEdit: (edit: LabelEdit) => void;
};

// Used inside accordion headers: nothing leaves this wrapper, or a click or a space key up
// would open or close the header.
const keep = (event: SyntheticEvent) => event.stopPropagation();

// Only the chips and the "+" button. The picker belongs to the page (LabelPicker), so it stays
// open when this row moves to another section.
function LabelChips({ labels, labelIds, ruleChips, targetId, targetName, noun, onEdit }: Props) {
    const assigned = labelsOf(labels, labelIds);

    return (
        <span className="desktop-label-chips" onClick={keep} onKeyDown={keep} onKeyUp={keep}>
            {assigned.map((item) => (
                <span key={item.id} className="desktop-label-chip">
                    {item.name}
                </span>
            ))}
            {sortedLabels(ruleChips ?? []).map((item) => (
                <span key={item.id} className="desktop-label-chip desktop-label-chip-rule" title={item.hint}>
                    {item.name}
                </span>
            ))}
            <IconButton
                size="small"
                color="inherit"
                aria-label={`Edit ${noun.many} of ${targetName}`}
                onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    onEdit({ targetId, targetName, position: { top: rect.bottom, left: rect.left } });
                }}
            >
                +
            </IconButton>
        </span>
    );
}

export default memo(LabelChips);
