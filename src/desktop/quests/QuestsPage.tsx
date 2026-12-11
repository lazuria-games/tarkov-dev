import { type MouseEvent, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Accordion, AccordionDetails, AccordionSummary, Checkbox, MenuItem, TextField } from "@mui/material";

import useQuestsData from "../../features/quests/index.js";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { objectiveTicked, pinOverrideSet, questMarked } from "../tracker/trackerSlice";
import { MANUAL_STATES, type ManualState, type PinOverride, type QuestState, type StateSource } from "../tracker/types";
import { type QuestFilter, questGroups } from "./quest-list";
import "./quests.css";

type PageQuest = {
    id: string;
    name: string;
    factionName: string;
    trader: { name?: string };
    objectives: { id: string; description: string; optional: boolean }[];
};

const STATE_LABELS: Record<QuestState, string> = {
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

const FILTERS: { value: QuestFilter; label: string }[] = [
    { value: "active", label: "Active" },
    { value: "all", label: "All" },
    ...(Object.keys(STATE_LABELS) as QuestState[]).map((state) => ({ value: state, label: STATE_LABELS[state] })),
];

// Clicks on controls inside an accordion header must not open or close it.
const keepClosed = (event: MouseEvent) => event.stopPropagation();

function PinSelect({ id, value }: { id: string; value: PinOverride | undefined }) {
    const dispatch = useDispatch<DesktopDispatch>();
    return (
        <TextField
            select
            size="small"
            label="Pins"
            value={value ?? "auto"}
            onClick={keepClosed}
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

export default function QuestsPage() {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests } = useQuestsData() as { data: PageQuest[] };
    const view = useSelector(selectTrackerView);
    const data = useSelector((root: DesktopRootState) => root.tracker.data);
    const [filter, setFilter] = useState<QuestFilter>("active");
    const [search, setSearch] = useState("");

    const byId = new Map(quests.map((quest) => [quest.id, quest]));
    const groups = questGroups(quests, view.statuses, { filter, search, faction: data.faction });
    const ticked = new Set(data.ticked);
    const noHistory = data.events.length === 0 && Object.keys(data.marks).length === 0 && data.imported === null;

    return (
        <div className="desktop-quests">
            {noHistory && (
                <div className="desktop-quests-hint">
                    No quest history yet. Play with the app open, or import Quest Viewer progress in Settings.
                </div>
            )}
            <div className="desktop-quests-filters">
                <TextField
                    select
                    size="small"
                    label="State"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value as QuestFilter)}
                    sx={{ minWidth: 170 }}
                >
                    {FILTERS.map((option) => (
                        <MenuItem key={option.value} value={option.value}>
                            {option.label}
                        </MenuItem>
                    ))}
                </TextField>
                <TextField
                    size="small"
                    label="Search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
            </div>
            {groups.length === 0 && <div className="desktop-quests-hint">No quests match.</div>}
            {groups.map((group) => (
                <section key={group.trader}>
                    <div className="desktop-quests-trader">{group.trader}</div>
                    {group.quests.map((questId) => {
                        const quest = byId.get(questId) as PageQuest;
                        const status = view.statuses.get(questId);
                        const mark = data.marks[questId]?.state;
                        return (
                            <Accordion key={questId} disableGutters slotProps={{ transition: { unmountOnExit: true } }}>
                                <AccordionSummary>
                                    <div className="desktop-quest-summary">
                                        <span className="desktop-quest-name">{quest.name}</span>
                                        {status && (
                                            <span className={`desktop-quest-badge desktop-quest-badge-${status.state}`}>
                                                {STATE_LABELS[status.state]} · {SOURCE_LABELS[status.source]}
                                            </span>
                                        )}
                                        <TextField
                                            select
                                            size="small"
                                            label="State"
                                            value={mark ?? "auto"}
                                            onClick={keepClosed}
                                            onChange={(event) =>
                                                dispatch(
                                                    questMarked({
                                                        questId,
                                                        state:
                                                            event.target.value === "auto"
                                                                ? null
                                                                : (event.target.value as ManualState),
                                                        at: Date.now(),
                                                    }),
                                                )
                                            }
                                            sx={{ minWidth: 140 }}
                                        >
                                            <MenuItem value="auto">Automatic</MenuItem>
                                            {MANUAL_STATES.map((state) => (
                                                <MenuItem key={state} value={state}>
                                                    {MANUAL_LABELS[state]}
                                                </MenuItem>
                                            ))}
                                        </TextField>
                                        <PinSelect id={questId} value={data.pinOverrides[questId]} />
                                    </div>
                                </AccordionSummary>
                                <AccordionDetails>
                                    {quest.objectives.map((objective) => (
                                        <div key={objective.id} className="desktop-objective">
                                            <Checkbox
                                                size="small"
                                                checked={ticked.has(objective.id)}
                                                onChange={(event) =>
                                                    dispatch(
                                                        objectiveTicked({
                                                            objectiveId: objective.id,
                                                            ticked: event.target.checked,
                                                        }),
                                                    )
                                                }
                                                slotProps={{ input: { "aria-label": objective.description } }}
                                            />
                                            <span className="desktop-objective-text">
                                                {objective.description}
                                                {objective.optional ? " (optional)" : ""}
                                            </span>
                                            <PinSelect id={objective.id} value={data.pinOverrides[objective.id]} />
                                        </div>
                                    ))}
                                </AccordionDetails>
                            </Accordion>
                        );
                    })}
                </section>
            ))}
        </div>
    );
}
