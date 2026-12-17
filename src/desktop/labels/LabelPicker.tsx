import { useState } from "react";
import { Checkbox, FormControlLabel, Popover, Typography } from "@mui/material";

import type { LabelEdit, LabelNoun } from "./LabelChips";
import { capitalize, sortedLabels } from "./labels";
import NewLabelField from "./NewLabelField";
import type { LabelSet } from "./types";

import "./labels.css";

type Props = {
    set: LabelSet;
    noun: LabelNoun;
    // The target being edited, or null while the picker is closed.
    edit: LabelEdit | null;
    // Labels of the target that a rule gives: ticked and locked, with the hint under them.
    locked?: Map<string, string>;
    onToggle: (targetId: string, labelId: string) => void;
    onCreate: (targetId: string, name: string) => void;
    onClose: () => void;
};

// One popover for the whole page. It sits at a fixed place on screen, so it stays open while the
// rows behind it move between sections.
export default function LabelPicker({ set, noun, edit, locked, onToggle, onCreate, onClose }: Props) {
    const open = edit !== null;
    // The last target: the box still shows it while it fades out (MUI unmounts it after that).
    const [shown, setShown] = useState(edit);
    if (edit && edit !== shown) setShown(edit);
    // Counts the openings. As a key it empties the name field even when the picker opens again
    // before the fade ended.
    const [opening, setOpening] = useState({ open, count: 0 });
    if (open !== opening.open) setOpening({ open, count: opening.count + (open ? 1 : 0) });

    return (
        <Popover
            open={open}
            anchorReference="anchorPosition"
            anchorPosition={shown?.position}
            onClose={onClose}
            // Dark like the dialogs: the theme does that for MuiDialog only.
            slotProps={{ paper: { sx: { backgroundColor: "var(--color-gunmetal-dark)" } } }}
        >
            {shown && (
                <div key={opening.count} className="desktop-label-popover">
                    <Typography variant="subtitle2">{`${capitalize(noun.many)} of ${shown.targetName}`}</Typography>
                    {sortedLabels(set.labels).map((item) => {
                        const hint = locked?.get(item.id);
                        return (
                            <FormControlLabel
                                key={item.id}
                                label={
                                    hint ? (
                                        <span>
                                            {item.name}
                                            <span className="desktop-label-hint">{hint}</span>
                                        </span>
                                    ) : (
                                        item.name
                                    )
                                }
                                control={
                                    <Checkbox
                                        size="small"
                                        checked={
                                            hint !== undefined || (set.assigned[shown.targetId] ?? []).includes(item.id)
                                        }
                                        disabled={hint !== undefined}
                                        onChange={() => {
                                            if (hint === undefined) onToggle(shown.targetId, item.id);
                                        }}
                                    />
                                }
                            />
                        );
                    })}
                    {set.labels.length === 0 ? <span>{`No ${noun.many} yet.`}</span> : null}
                    <NewLabelField
                        set={set}
                        noun={noun}
                        onCreate={(name) => onCreate(shown.targetId, name)}
                        autoFocus={set.labels.length === 0}
                    />
                </div>
            )}
        </Popover>
    );
}
