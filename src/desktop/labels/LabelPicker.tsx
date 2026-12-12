import { Checkbox, FormControlLabel, Popover, Typography } from "@mui/material";

import type { LabelEdit, LabelNoun } from "./LabelChips";
import NewLabelField from "./NewLabelField";
import type { LabelSet } from "./types";

import "./labels.css";

type Props = {
    set: LabelSet;
    noun: LabelNoun;
    // The target being edited, or null while the picker is closed.
    edit: LabelEdit | null;
    onToggle: (targetId: string, labelId: string) => void;
    onCreate: (targetId: string, name: string) => void;
    onClose: () => void;
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// One popover for the whole page. It sits at a fixed place on screen, so it stays open while the
// rows behind it move between sections.
export default function LabelPicker({ set, noun, edit, onToggle, onCreate, onClose }: Props) {
    return (
        <Popover
            open={edit !== null}
            anchorReference="anchorPosition"
            anchorPosition={edit?.position}
            onClose={onClose}
        >
            {/* Mounted only while open (MUI), so a half-typed name is gone at the next opening. */}
            {edit && (
                <div className="desktop-label-popover">
                    <Typography variant="subtitle2">{`${capitalize(noun.many)} of ${edit.targetName}`}</Typography>
                    {set.labels.map((item) => (
                        <FormControlLabel
                            key={item.id}
                            label={item.name}
                            control={
                                <Checkbox
                                    size="small"
                                    checked={(set.assigned[edit.targetId] ?? []).includes(item.id)}
                                    onChange={() => onToggle(edit.targetId, item.id)}
                                />
                            }
                        />
                    ))}
                    {set.labels.length === 0 ? <span>{`No ${noun.many} yet.`}</span> : null}
                    <NewLabelField
                        set={set}
                        noun={noun}
                        onCreate={(name) => onCreate(edit.targetId, name)}
                        autoFocus={set.labels.length === 0}
                    />
                </div>
            )}
        </Popover>
    );
}
