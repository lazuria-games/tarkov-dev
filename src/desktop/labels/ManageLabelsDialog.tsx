import { type ReactNode, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from "@mui/material";

import type { LabelNoun } from "./LabelChips";
import { labelNameError, sortedLabels } from "./labels";
import NewLabelField from "./NewLabelField";
import type { Label, LabelSet } from "./types";

import "./labels.css";

type Props = {
    set: LabelSet;
    title: string;
    noun: LabelNoun;
    // What wears a label, e.g. quests.
    targets: LabelNoun;
    onCreate: (name: string) => void;
    onRename: (id: string, name: string) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
    // Shown under each label's row, and after the list.
    renderExtra?: (label: Label) => ReactNode;
    children?: ReactNode;
};

function RenameField({ label, set, onRename }: { label: Label; set: LabelSet; onRename: Props["onRename"] }) {
    const [draft, setDraft] = useState(label.name);
    const [error, setError] = useState<string | null>(null);

    const commit = () => {
        if (draft.trim() === label.name) {
            setDraft(label.name);
            setError(null);
            return;
        }
        const problem = labelNameError(set, draft, label.id);
        if (problem) {
            setError(problem);
            setDraft(label.name);
            return;
        }
        setError(null);
        onRename(label.id, draft.trim());
    };

    return (
        <TextField
            size="small"
            value={draft}
            error={error !== null}
            helperText={error}
            onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
            }}
            onBlur={commit}
            onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.querySelector("input")?.blur();
            }}
            slotProps={{ htmlInput: { "aria-label": `Name of ${label.name}` } }}
        />
    );
}

function wornBy(set: LabelSet, labelId: string): number {
    return Object.values(set.assigned).filter((ids) => ids.includes(labelId)).length;
}

export default function ManageLabelsDialog({
    set,
    title,
    noun,
    targets,
    onCreate,
    onRename,
    onDelete,
    onClose,
    renderExtra,
    children,
}: Props) {
    const [confirming, setConfirming] = useState<string | null>(null);
    // A to Z as of the opening. A rename is saved on blur: if its row moved at once, the click that
    // caused the blur would miss its button.
    const [order] = useState(() => sortedLabels(set.labels).map((label) => label.id));
    const place = (label: Label) => (order.includes(label.id) ? order.indexOf(label.id) : order.length);
    const rows = [...set.labels].sort((a, b) => place(a) - place(b));

    const question = (label: Label) => {
        const n = wornBy(set, label.id);
        if (n === 0) return `Delete "${label.name}"? It is on no ${targets.many}.`;
        const kind = n === 1 ? targets.one : targets.many;
        return `Delete "${label.name}"? It is on ${n} ${kind}. The ${kind} stay${n === 1 ? "s" : ""}.`;
    };

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="xs">
            <DialogTitle>{title}</DialogTitle>
            <DialogContent>
                {set.labels.length === 0 ? <Typography>{`No ${noun.many} yet.`}</Typography> : null}
                {rows.map((label) => (
                    <div key={label.id} className="desktop-label-row">
                        <RenameField label={label} set={set} onRename={onRename} />
                        <Button
                            color="error"
                            aria-label={`Delete ${label.name}`}
                            onClick={() => setConfirming(label.id)}
                        >
                            Delete
                        </Button>
                        {confirming === label.id ? (
                            <div className="desktop-label-confirm" role="alert">
                                <Typography>{question(label)}</Typography>
                                <Button
                                    color="error"
                                    onClick={() => {
                                        onDelete(label.id);
                                        setConfirming(null);
                                    }}
                                >
                                    {`Delete ${noun.one}`}
                                </Button>
                                <Button color="inherit" onClick={() => setConfirming(null)}>
                                    Keep
                                </Button>
                            </div>
                        ) : null}
                        {renderExtra ? <div className="desktop-label-extra">{renderExtra(label)}</div> : null}
                    </div>
                ))}
                <NewLabelField set={set} noun={noun} onCreate={onCreate} />
                {children}
            </DialogContent>
            <DialogActions>
                <Button color="inherit" onClick={onClose}>
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}
