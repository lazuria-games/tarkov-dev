import { type SyntheticEvent, memo, useState } from "react";
import { Checkbox, FormControlLabel, IconButton, Popover } from "@mui/material";

import { labelsOf } from "./labels";
import NewLabelField from "./NewLabelField";
import type { LabelSet } from "./types";

import "./labels.css";

// What a label is called: "group"/"groups" or "category"/"categories".
export type LabelNoun = { one: string; many: string };

type Props = {
    set: LabelSet;
    targetId: string;
    targetName: string;
    noun: LabelNoun;
    onToggle: (labelId: string) => void;
    onCreate: (name: string) => void;
};

// Used inside accordion headers: React events bubble through the popover's portal, and a space
// key up would click the header, so nothing leaves this wrapper.
const keep = (event: SyntheticEvent) => event.stopPropagation();

function PopoverBody({ set, targetId, noun, onToggle, onCreate }: Omit<Props, "targetName">) {
    return (
        <div className="desktop-label-popover">
            {set.labels.map((item) => (
                <FormControlLabel
                    key={item.id}
                    label={item.name}
                    control={
                        <Checkbox
                            size="small"
                            checked={(set.assigned[targetId] ?? []).includes(item.id)}
                            onChange={() => onToggle(item.id)}
                        />
                    }
                />
            ))}
            {set.labels.length === 0 ? <span>{`No ${noun.many} yet.`}</span> : null}
            <NewLabelField set={set} noun={noun} onCreate={onCreate} autoFocus={set.labels.length === 0} />
        </div>
    );
}

function LabelChips({ set, targetId, targetName, noun, onToggle, onCreate }: Props) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const assigned = labelsOf(set, targetId);

    return (
        <span className="desktop-label-chips" onClick={keep} onKeyDown={keep} onKeyUp={keep}>
            {assigned.map((item) => (
                <span key={item.id} className="desktop-label-chip">
                    {item.name}
                </span>
            ))}
            <IconButton
                size="small"
                aria-label={`Edit ${noun.many} of ${targetName}`}
                onClick={(event) => setAnchor(event.currentTarget)}
            >
                +
            </IconButton>
            <Popover open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
                {/* Mounted only while open (MUI), so a half-typed name is gone at the next opening. */}
                <PopoverBody set={set} targetId={targetId} noun={noun} onToggle={onToggle} onCreate={onCreate} />
            </Popover>
        </span>
    );
}

export default memo(LabelChips);
