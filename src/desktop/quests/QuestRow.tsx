import { type SyntheticEvent, memo } from "react";
import { shallowEqual, useDispatch, useSelector } from "react-redux";
import { Accordion, AccordionDetails, AccordionSummary, Checkbox, MenuItem, TextField } from "@mui/material";

import LabelChips, { type LabelEdit } from "../labels/LabelChips";
import NotesBox from "../notebook/NotesBox";
import { objectivePhotos, pinPhotos, selectPhotosByPlace } from "../notebook/places";
import type { PhotoPlace } from "../notebook/types";
import PhotoStrip from "../photos/PhotoStrip";
import { openLink } from "../shell/open-link";
import type { Label } from "../labels/types";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { objectiveTicked, pinOverrideSet, questMarked } from "../tracker/trackerSlice";
import { MANUAL_STATES, type ManualState, type PinOverride, type QuestState, type StateSource } from "../tracker/types";
import type { GraphQuest } from "./graph/types";
import { pinTargets, type PinMaps, type PinObjective } from "./quest-pins";
import { GROUP_NOUN, STATE_LABELS } from "./quest-text";

export type PageQuest = GraphQuest & {
    wikiLink?: string;
    map?: { id: string } | null;
    objectives: ({ description: string; optional: boolean; type: string; maps?: { id: string }[] } & PinObjective)[];
};

const MANUAL_LABELS: Record<ManualState, string> = {
    notStarted: "Not started",
    accepted: "Accepted",
    turnedIn: "Turned in",
    failed: "Failed",
};

const SOURCE_LABELS: Record<StateSource, string> = { log: "log", manual: "manual", inferred: "inferred" };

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

// These read the photos themselves, and compare them one by one as each call makes a new array: so a
// photo added elsewhere renders neither the row nor these.
function ObjectivePhotos({ objectiveId, name }: { objectiveId: string; name: string }) {
    const photos = useSelector(
        (root: DesktopRootState) => objectivePhotos(root.notebook.data.photos, objectiveId),
        shallowEqual,
    );
    return <PhotoStrip place={{ kind: "objective", objectiveId }} placeName={name} photos={photos} />;
}

function QuestPhotos({ questId, name }: { questId: string; name: string }) {
    const place: PhotoPlace = { kind: "quest", questId };
    const photos = useSelector((root: DesktopRootState) => pinPhotos(selectPhotosByPlace(root), place), shallowEqual);
    return (
        <div className="desktop-quest-photos">
            <h4 className="desktop-quest-photos-title">Photos</h4>
            <PhotoStrip place={place} placeName={name} photos={photos} />
        </div>
    );
}

// Only mounted while the row is open, so it reads the ticks and overrides itself.
function Objectives({
    quest,
    pinMaps,
    onShowPins,
}: {
    quest: PageQuest;
    pinMaps: PinMaps;
    onShowPins: Props["onShowPins"];
}) {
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
                    {onShowPins &&
                        pinTargets(objective, pinMaps).map((target) => (
                            <button
                                key={target.key}
                                type="button"
                                className="desktop-objective-pin"
                                aria-label={`Show on ${target.name}: ${objective.description}`}
                                onClick={() => onShowPins(target.mapKeys, objective.id)}
                            >
                                {`\u{1F4CD} ${target.name}`}
                            </button>
                        ))}
                    <PinSelect id={objective.id} value={overrides[objective.id]} />
                    <ObjectivePhotos objectiveId={objective.id} name={`${quest.name}: ${objective.description}`} />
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
    labels: Label[];
    // The ids of this quest's own groups.
    labelIds: string[] | undefined;
    // Gets the clicked star too, so the page can keep it where it is on screen.
    onTrack: (questId: string, tracked: boolean, star: HTMLElement) => void;
    onEdit: (edit: LabelEdit) => void;
    // Opens the row from the start.
    startOpen?: boolean;
    // The quest chosen in the graph: its rows have an outline.
    chosen?: boolean;
    // The player opened the row. Closing it or starting open doesn't count.
    onOpen?: (questId: string) => void;
    pinMaps: PinMaps;
    // Without it the objectives have no 📍 buttons.
    onShowPins?: (mapKeys: string[], objectiveId: string) => void;
};

// Takes only values that stay equal between renders, so a change to one quest leaves the other rows alone.
function QuestRow({
    quest,
    state,
    source,
    mark,
    pinOverride,
    tracked,
    labels,
    labelIds,
    onTrack,
    onEdit,
    startOpen,
    chosen,
    onOpen,
    pinMaps,
    onShowPins,
}: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const questId = quest.id;

    return (
        <Accordion
            className={chosen ? "desktop-quest-chosen" : undefined}
            disableGutters
            defaultExpanded={startOpen}
            onChange={(_event, open) => {
                if (open) onOpen?.(questId);
            }}
            slotProps={{ transition: { unmountOnExit: true } }}
        >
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
                            onTrack(questId, !tracked, event.currentTarget);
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
                    {quest.wikiLink && (
                        <button
                            type="button"
                            className="desktop-quest-wiki"
                            aria-label={`Wiki page of ${quest.name}`}
                            {...keepClosed}
                            onClick={(event) => {
                                event.stopPropagation();
                                void openLink(quest.wikiLink as string);
                            }}
                        >
                            {"Wiki \u2197"}
                        </button>
                    )}
                    <LabelChips
                        labels={labels}
                        labelIds={labelIds}
                        targetId={questId}
                        targetName={quest.name}
                        noun={GROUP_NOUN}
                        onEdit={onEdit}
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
                <Objectives quest={quest} pinMaps={pinMaps} onShowPins={onShowPins} />
                <NotesBox questId={questId} />
                <QuestPhotos questId={questId} name={quest.name} />
            </AccordionDetails>
        </Accordion>
    );
}

// The store hands out new quest objects whenever the shown pins change, so the quest is compared by
// the fields the row reads. The quests are fetched again every 10 minutes, so an open row may keep old pin buttons until it mounts again; that is accepted, so pins aren't compared.
function sameQuest(a: PageQuest, b: PageQuest) {
    return (
        a === b ||
        (a.id === b.id &&
            a.name === b.name &&
            a.trader.name === b.trader.name &&
            a.wikiLink === b.wikiLink &&
            a.objectives.length === b.objectives.length &&
            a.objectives.every((o, i) => {
                const other = b.objectives[i];
                return o.id === other.id && o.description === other.description && o.optional === other.optional;
            }))
    );
}

const sameProps = (a: Props, b: Props) =>
    a.state === b.state &&
    a.source === b.source &&
    a.mark === b.mark &&
    a.pinOverride === b.pinOverride &&
    a.tracked === b.tracked &&
    a.labels === b.labels &&
    a.labelIds === b.labelIds &&
    a.onTrack === b.onTrack &&
    a.onEdit === b.onEdit &&
    a.startOpen === b.startOpen &&
    a.chosen === b.chosen &&
    a.onOpen === b.onOpen &&
    a.pinMaps === b.pinMaps &&
    a.onShowPins === b.onShowPins &&
    sameQuest(a.quest, b.quest);

export default memo(QuestRow, sameProps);
