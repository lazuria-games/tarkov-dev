import { memo } from "react";
import { useDispatch } from "react-redux";
import { Accordion, AccordionDetails, AccordionSummary, TextField } from "@mui/material";

import LabelChips, { type LabelEdit } from "../labels/LabelChips";
import type { Label } from "../labels/types";
import type { DesktopDispatch } from "../store";
import { labelTarget } from "./categories";
import { CATEGORY_NOUN } from "./fir-text";
import { ownedSet } from "./firSlice";
import { clampOwned } from "./needs";
import type { FirRow } from "./types";

type Props = {
    row: FirRow;
    labels: Label[];
    // The ids of this row's own categories.
    labelIds: string[] | undefined;
    onEdit: (edit: LabelEdit) => void;
};

// Takes only values that stay equal between renders, so ticking one category leaves the other rows alone.
function FirRowView({ row, labels, labelIds, onEdit }: Props) {
    const dispatch = useDispatch<DesktopDispatch>();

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
                        <span className="fir-source-text">
                            {source.label}
                            {source.conditions.length > 0 ? ` · ${source.conditions.join(" · ")}` : ""}
                        </span>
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
                    </div>
                ))}
            </AccordionDetails>
        </Accordion>
    );
}

export default memo(FirRowView);
