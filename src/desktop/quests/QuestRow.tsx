import { type SyntheticEvent, memo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Accordion, AccordionDetails, AccordionSummary, Checkbox, MenuItem, TextField } from "@mui/material";

import LabelChips, { type LabelNoun } from "../labels/LabelChips";
import type { LabelSet } from "../labels/types";
import type { DesktopDispatch, DesktopRootState } from "../store";
import {
    objectiveTicked,
    pinOverrideSet,
    questGroupCreated,
    questGroupToggled,
    questMarked,
    questTracked,
} from "../tracker/trackerSlice";
import { MANUAL_STATES, type ManualState, type PinOverride, type QuestState, type StateSource } from "../tracker/types";

export type PageQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { id: string; name?: string };
    map?: { id: string } | null;
    objectives: { id: string; description: string; optional: boolean; type: string; maps?: { id: string }[] }[];
};

export const STATE_LABELS: Record<QuestState, string> = {
    locked: "Locked",
    available: "Available",
    accepted: "Accepted",
    readyToTurnIn: "Ready to turn in",
    turnedIn: "Turned in",
    failed: "Failed",
};

const MANUAL_LABELS: Record<ManualState, string> = {
    notStarted: "Not started",
    accepted: "Accepted",
    turnedIn: "Turned in",
    failed: "Failed",
};

const SOURCE_LABELS: Record<StateSource, string> = { log: "log", manual: "manual", inferred: "inferred" };

// Module-level so the memoized LabelChips sees the same object on every render.
const GROUP_NOUN: LabelNoun = { one: "group", many: "groups" };

// Clicks and keys on controls inside an accordion header must not open or close it.
const stop = (event: SyntheticEvent) => event.stopPropagation();
const keepClosed = { onClick: stop, onKeyDown: stop, onKeyUp: stop };

function PinSelect({ id, value }: { id: string; value: PinOverride | undefined }) {
    const dispatch = useDispatch<DesktopDispatch>();
    return (
        <TextField
            select
            size="small"
            label="Pins"
            value={value ?? "auto"}
            {...keepClosed}
            onChange={(event) =>
                dispatch(
                    pinOverrideSet({
                        id,
                        value: event.target.value === "auto" ? null : (event.target.value as PinOverride),
                    }),
                )
            }
            sx={{ minWidth: 120 }}
        >
            <MenuItem value="auto">Automatic</MenuItem>
            <MenuItem value="shown">Show</MenuItem>
            <MenuItem value="hidden">Hide</MenuItem>
        </TextField>
    );
}

// Only mounted while the row is open, so it reads the ticks and overrides itself.
function Objectives({ quest }: { quest: PageQuest }) {
    const dispatch = useDispatch<DesktopDispatch>();
    const ticked = useSelector((root: DesktopRootState) => root.tracker.data.ticked);
    const overrides = useSelector((root: DesktopRootState) => root.tracker.data.pinOverrides);
    return (
        <>
            {quest.objectives.map((objective) => (
                <div key={objective.id} className="desktop-objective">
                    <Checkbox
                        size="small"
                        checked={ticked.includes(objective.id)}
                        onChange={(event) =>
                            dispatch(objectiveTicked({ objectiveId: objective.id, ticked: event.target.checked }))
                        }
                        slotProps={{ input: { "aria-label": objective.description } }}
                    />
                    <span className="desktop-objective-text">
                        {objective.description}
                        {objective.optional ? " (optional)" : ""}
                    </span>
                    <PinSelect id={objective.id} value={overrides[objective.id]} />
                </div>
            ))}
        </>
    );
}

type Props = {
    quest: PageQuest;
    state: QuestState | undefined;
    source: StateSource | undefined;
    mark: ManualState | undefined;
    pinOverride: PinOverride | undefined;
    tracked: boolean;
    groups: LabelSet;
};

// Takes only values that stay equal between renders, so starring one quest leaves the other rows alone.
function QuestRow({ quest, state, source, mark, pinOverride, tracked, groups }: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const questId = quest.id;

    const onToggleGroup = useCallback(
        (labelId: string) => dispatch(questGroupToggled({ targetId: questId, labelId })),
        [dispatch, questId],
    );
    const onCreateGroup = useCallback(
        (name: string) => {
            const id = crypto.randomUUID();
            dispatch(questGroupCreated({ id, name }));
            dispatch(questGroupToggled({ targetId: questId, labelId: id }));
        },
        [dispatch, questId],
    );

    return (
        <Accordion disableGutters slotProps={{ transition: { unmountOnExit: true } }}>
            {/* A div: the star and the group button inside it are real buttons, and buttons can't nest. */}
            <AccordionSummary component="div">
                <div className="desktop-quest-summary">
                    <button
                        type="button"
                        className="desktop-quest-star"
                        aria-label={`Track ${quest.name}`}
                        aria-pressed={tracked}
                        {...keepClosed}
                        onClick={(event) => {
                            event.stopPropagation();
                            dispatch(questTracked({ questId, tracked: !tracked }));
                        }}
                    >
                        {tracked ? "\u2605" : "\u2606"}
                    </button>
                    <span className="desktop-quest-name">{quest.name}</span>
                    {state && source && (
                        <span className={`desktop-quest-badge desktop-quest-badge-${state}`}>
                            {STATE_LABELS[state]} · {SOURCE_LABELS[source]}
                        </span>
                    )}
                    <span className="desktop-quest-trader">{quest.trader.name ?? "Unknown trader"}</span>
                    <LabelChips
                        set={groups}
                        targetId={questId}
                        targetName={quest.name}
                        noun={GROUP_NOUN}
                        onToggle={onToggleGroup}
                        onCreate={onCreateGroup}
                    />
                    <TextField
                        select
                        size="small"
                        label="State"
                        value={mark ?? "auto"}
                        {...keepClosed}
                        onChange={(event) =>
                            dispatch(
                                questMarked({
                                    questId,
                                    state: event.target.value === "auto" ? null : (event.target.value as ManualState),
                                    at: Date.now(),
                                }),
                            )
                        }
                        sx={{ minWidth: 140 }}
                    >
                        <MenuItem value="auto">Automatic</MenuItem>
                        {MANUAL_STATES.map((manual) => (
                            <MenuItem key={manual} value={manual}>
                                {MANUAL_LABELS[manual]}
                            </MenuItem>
                        ))}
                    </TextField>
                    <PinSelect id={questId} value={pinOverride} />
                </div>
            </AccordionSummary>
            <AccordionDetails>
                <Objectives quest={quest} />
            </AccordionDetails>
        </Accordion>
    );
}

export default memo(QuestRow);
