import { memo } from "react";
import { useDispatch } from "react-redux";
import { Accordion, AccordionDetails, AccordionSummary, Button, TextField } from "@mui/material";

import LabelChips, { type LabelEdit } from "../labels/LabelChips";
import type { Label } from "../labels/types";
import type { DesktopDispatch } from "../store";
import { labelTarget } from "./categories";
import { CATEGORY_NOUN } from "./fir-text";
import { ownedSet } from "./firSlice";
import { clampOwned } from "./needs";
import { type CategoryRule, type RuleNames, ruleText } from "./rules";
import type { FirRow, FirSource } from "./types";

type Props = {
    row: FirRow;
    labels: Label[];
    // The ids of this row's own categories.
    labelIds: string[] | undefined;
    // The categories rules give this row, with the rule that gave each.
    rules: Map<string, CategoryRule> | undefined;
    names: RuleNames;
    onEdit: (edit: LabelEdit) => void;
    onOpenQuest?: (questId: string) => void;
    onIgnoreQuest: (questId: string) => void;
};

function SourceText({ source, onOpenQuest }: { source: FirSource; onOpenQuest?: (questId: string) => void }) {
    const conditions = source.conditions.length > 0 ? ` · ${source.conditions.join(" · ")}` : "";
    const { origin } = source;
    if (origin.kind !== "quest" || !onOpenQuest)
        return <span className="fir-source-text">{source.label + conditions}</span>;
    return (
        <span className="fir-source-text">
            <button type="button" className="fir-link" onClick={() => onOpenQuest(origin.questId)}>
                {origin.questName}
            </button>
            {` (${origin.traderName})${conditions}`}
        </span>
    );
}

// Takes only values that stay equal between renders, so ticking one category leaves the other rows alone.
function FirRowView({ row, labels, labelIds, rules, names, onEdit, onOpenQuest, onIgnoreQuest }: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const ruleChips = [...(rules ?? [])].flatMap(([id, rule]) => {
        const label = labels.find((l) => l.id === id);
        return label ? [{ id, name: label.name, hint: `From rule "${ruleText(rule, names)}"` }] : [];
    });

    return (
        <Accordion
            disableGutters
            className={row.have === row.need ? "fir-row-done" : undefined}
            slotProps={{ transition: { unmountOnExit: true } }}
        >
            {/* A div, not a button: the chips inside hold buttons of their own. */}
            <AccordionSummary component="div">
                <div className="fir-summary">
                    {row.iconLink ? (
                        <img className="fir-icon" src={row.iconLink} alt="" width={32} height={32} />
                    ) : (
                        <span className="fir-icon" />
                    )}
                    <span className="fir-name">{row.name}</span>
                    {!row.fir && <span className="fir-chip">not FIR</span>}
                    <LabelChips
                        labels={labels}
                        labelIds={labelIds}
                        ruleChips={ruleChips}
                        targetId={labelTarget(row)}
                        targetName={row.name}
                        noun={CATEGORY_NOUN}
                        onEdit={onEdit}
                    />
                    <span className="fir-count">
                        {row.have} / {row.need}
                    </span>
                </div>
            </AccordionSummary>
            <AccordionDetails>
                {row.sources.map((source) => (
                    <div key={source.id} className="fir-source">
                        <SourceText source={source} onOpenQuest={onOpenQuest} />
                        <TextField
                            type="number"
                            size="small"
                            value={source.owned}
                            onChange={(event) =>
                                dispatch(
                                    ownedSet({
                                        sourceId: source.id,
                                        count: clampOwned(event.target.value, source.need),
                                    }),
                                )
                            }
                            slotProps={{
                                htmlInput: { "min": 0, "max": source.need, "aria-label": `Owned for ${source.label}` },
                            }}
                            sx={{ width: 90 }}
                        />
                        <span className="fir-count">/ {source.need}</span>
                        {source.origin.kind === "quest" && (
                            <Button
                                size="small"
                                color="inherit"
                                aria-label={`Ignore ${source.origin.questName} for FIR`}
                                onClick={() => source.origin.kind === "quest" && onIgnoreQuest(source.origin.questId)}
                            >
                                Ignore quest
                            </Button>
                        )}
                    </div>
                ))}
            </AccordionDetails>
        </Accordion>
    );
}

export default memo(FirRowView);
