import { useState } from "react";
import { Autocomplete, Button, MenuItem, TextField } from "@mui/material";

import type { Label } from "../labels/types";
import { type CategoryRule, type RuleNames, ruleText, sameRule } from "./rules";

type Option = { rule: CategoryRule; text: string };

type Props = {
    label: Label;
    rules: CategoryRule[];
    names: RuleNames;
    options: (kind: CategoryRule["kind"]) => Option[];
    onAdd: (rule: CategoryRule) => void;
    onRemove: (rule: CategoryRule) => void;
};

const KINDS: { kind: CategoryRule["kind"]; text: string }[] = [
    { kind: "handbook", text: "Handbook category" },
    { kind: "trader", text: "Trader" },
    { kind: "quest", text: "Quest" },
    { kind: "station", text: "Station" },
    { kind: "stationLevel", text: "Station level" },
];

// The includes of one of the player's categories: an item is in it when any of them matches.
export default function CategoryRulesEditor({ label, rules, names, options, onAdd, onRemove }: Props) {
    const [adding, setAdding] = useState(false);
    const [kind, setKind] = useState<CategoryRule["kind"]>("trader");
    const offered = adding ? options(kind).filter((o) => !rules.some((r) => sameRule(r, o.rule))) : [];

    return (
        <div className="fir-rules">
            <span className="fir-rules-title">Includes:</span>
            {rules.map((rule) => {
                const text = ruleText(rule, names);
                return (
                    <span key={text} className="desktop-label-chip fir-rule-chip">
                        {text}
                        <button
                            type="button"
                            className="fir-rule-remove"
                            aria-label={`Remove ${text} from ${label.name}`}
                            onClick={() => onRemove(rule)}
                        >
                            ×
                        </button>
                    </span>
                );
            })}
            {adding ? (
                <span className="fir-rules-add">
                    <TextField
                        select
                        size="small"
                        label="Kind"
                        value={kind}
                        onChange={(event) => setKind(event.target.value as CategoryRule["kind"])}
                        sx={{ minWidth: 150 }}
                    >
                        {KINDS.map((k) => (
                            <MenuItem key={k.kind} value={k.kind}>
                                {k.text}
                            </MenuItem>
                        ))}
                    </TextField>
                    <Autocomplete
                        size="small"
                        options={offered}
                        getOptionLabel={(option) => option.text}
                        isOptionEqualToValue={(a, b) => sameRule(a.rule, b.rule)}
                        onChange={(_event, option) => {
                            if (!option) return;
                            onAdd(option.rule);
                            setAdding(false);
                        }}
                        renderInput={(params) => <TextField {...params} label="Include" autoFocus />}
                        slotProps={{ paper: { sx: { backgroundColor: "var(--color-gunmetal-dark)" } } }}
                        sx={{ minWidth: 240 }}
                    />
                    <Button size="small" color="inherit" onClick={() => setAdding(false)}>
                        Cancel
                    </Button>
                </span>
            ) : (
                <Button
                    size="small"
                    color="inherit"
                    aria-label={`Add include to ${label.name}`}
                    onClick={() => setAdding(true)}
                >
                    + Add
                </Button>
            )}
        </div>
    );
}
