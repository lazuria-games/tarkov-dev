import { useState } from "react";
import { Button, Checkbox, FormControlLabel, Popover, Typography } from "@mui/material";

import { sortedLabels } from "../labels/labels";
import type { Label } from "../labels/types";
import type { HandbookCategory } from "./categories";

type Props = {
    // "handbook:<id>", "custom:<label id>" or "custom:none"
    hidden: string[];
    handbook: HandbookCategory[];
    labels: Label[];
    onChange: (hidden: string[]) => void;
};

const byName = (a: HandbookCategory, b: HandbookCategory) => a.name.localeCompare(b.name);

// Hides items by handbook category (top-level ones, each with its subcategories under it) or by the
// player's categories.
export default function FirFilterMenu({ hidden, handbook, labels, onChange }: Props) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const toggle = (entry: string) =>
        onChange(hidden.includes(entry) ? hidden.filter((e) => e !== entry) : [...hidden, entry]);
    const entry = (key: string, name: string, indent = false) => (
        <FormControlLabel
            key={key}
            className={indent ? "fir-filter-sub" : undefined}
            label={name}
            control={
                <Checkbox
                    size="small"
                    checked={hidden.includes(key)}
                    onChange={() => toggle(key)}
                    slotProps={{ input: { "aria-label": `Hide ${name}` } }}
                />
            }
        />
    );
    // The data has a top-level category with no name and nothing in it; a blank checkbox helps no one.
    const top = handbook.filter((c) => !c.parent && c.name).sort(byName);
    // An entry whose category is gone (deleted, or no longer in the data) has no checkbox to clear it,
    // so it is not counted.
    const listed = hidden.filter(
        (e) =>
            e === "custom:none" ||
            labels.some((label) => e === `custom:${label.id}`) ||
            handbook.some((category) => e === `handbook:${category.id}`),
    ).length;

    return (
        <>
            <Button size="small" color="inherit" onClick={(event) => setAnchor(event.currentTarget)}>
                {listed > 0 ? `Filter (${listed})` : "Filter"}
            </Button>
            <Popover
                open={anchor !== null}
                anchorEl={anchor}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                slotProps={{ paper: { sx: { backgroundColor: "var(--color-gunmetal-dark)" } } }}
            >
                <div className="fir-filter">
                    <Typography variant="subtitle2">Hide my categories</Typography>
                    {sortedLabels(labels).map((label) => entry(`custom:${label.id}`, label.name))}
                    {entry("custom:none", "No category")}
                    <Typography variant="subtitle2">Hide handbook categories</Typography>
                    {top.map((category) => [
                        entry(`handbook:${category.id}`, category.name),
                        ...handbook
                            .filter((c) => c.parent === category.id)
                            .sort(byName)
                            .map((sub) => entry(`handbook:${sub.id}`, sub.name, true)),
                    ])}
                </div>
            </Popover>
        </>
    );
}
