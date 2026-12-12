import { useState } from "react";
import { Button, TextField } from "@mui/material";

import type { LabelNoun } from "./LabelChips";
import { labelNameError } from "./labels";
import type { LabelSet } from "./types";

type Props = {
    set: LabelSet;
    noun: LabelNoun;
    onCreate: (name: string) => void;
    autoFocus?: boolean;
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The "New group" box with its Add button. Says why a name is refused and creates nothing then.
export default function NewLabelField({ set, noun, onCreate, autoFocus }: Props) {
    const [draft, setDraft] = useState("");
    const [error, setError] = useState<string | null>(null);

    const add = () => {
        const problem = labelNameError(set, draft);
        if (problem) {
            setError(problem);
            return;
        }
        onCreate(draft.trim());
        setDraft("");
        setError(null);
    };

    return (
        <div className="desktop-label-add">
            <TextField
                size="small"
                label={capitalize(`New ${noun.one}`)}
                value={draft}
                error={error !== null}
                helperText={error}
                autoFocus={autoFocus}
                onChange={(event) => {
                    setDraft(event.target.value);
                    setError(null);
                }}
                onKeyDown={(event) => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        add();
                    }
                }}
            />
            <Button variant="outlined" onClick={add}>
                Add
            </Button>
        </div>
    );
}
