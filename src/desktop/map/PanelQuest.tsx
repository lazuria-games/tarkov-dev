import { Checkbox } from "@mui/material";
import { mdiEye, mdiEyeOff } from "@mdi/js";
import { Icon } from "@mdi/react";
import { useDispatch, useSelector } from "react-redux";

import type { DesktopDispatch, DesktopRootState } from "../store";
import { objectiveTicked, questTracked } from "../tracker/trackerSlice";
import type { MapQuest } from "./map-quests";

type ShowPins = (objectiveId: string) => void;

// Only mounted while the row is open, so it reads the ticks itself.
function Objectives({ quest, onShowPins }: { quest: MapQuest; onShowPins: ShowPins }) {
    const dispatch = useDispatch<DesktopDispatch>();
    const ticked = useSelector((root: DesktopRootState) => root.tracker.data.ticked);
    return (
        <div className="desktop-panel-objectives">
            {quest.objectives.map((objective) => (
                <div key={objective.id} className="desktop-panel-objective">
                    <Checkbox
                        size="small"
                        checked={ticked.includes(objective.id)}
                        onChange={(event) =>
                            dispatch(objectiveTicked({ objectiveId: objective.id, ticked: event.target.checked }))
                        }
                        slotProps={{ input: { "aria-label": objective.description } }}
                    />
                    <span className="desktop-panel-objective-text">
                        {objective.description}
                        {objective.optional ? " (optional)" : ""}
                    </span>
                    {objective.hasPin && (
                        <button
                            type="button"
                            className="desktop-panel-icon"
                            aria-label={`Go to pin: ${objective.description}`}
                            onClick={() => onShowPins(objective.id)}
                        >
                            📍
                        </button>
                    )}
                </div>
            ))}
            {quest.elsewhere > 0 && <div className="desktop-panel-note">{quest.elsewhere} more on other maps</div>}
        </div>
    );
}

type Props = {
    quest: MapQuest;
    open: boolean;
    onToggle: () => void;
    onEye: () => void;
    onShowPins: ShowPins;
};

export default function PanelQuest({ quest, open, onToggle, onEye, onShowPins }: Props) {
    const dispatch = useDispatch<DesktopDispatch>();
    const shown = quest.pins === "shown";
    const hasEye = shown || quest.pins === "hidden";
    return (
        <div className="desktop-panel-quest">
            <div className="desktop-panel-quest-row">
                {hasEye ? (
                    <button
                        type="button"
                        className={`desktop-panel-icon${shown ? "" : " desktop-panel-icon-off"}`}
                        aria-label={`Show pins of ${quest.name}`}
                        aria-pressed={shown}
                        onClick={onEye}
                    >
                        <Icon path={shown ? mdiEye : mdiEyeOff} size="18px" />
                    </button>
                ) : (
                    <span className="desktop-panel-icon desktop-panel-icon-off" aria-hidden="true">
                        –
                    </span>
                )}
                <button
                    type="button"
                    className="desktop-panel-icon desktop-panel-star"
                    aria-label={`Track ${quest.name}`}
                    aria-pressed={quest.tracked}
                    onClick={() => dispatch(questTracked({ questId: quest.id, tracked: !quest.tracked }))}
                >
                    {quest.tracked ? "\u2605" : "\u2606"}
                </button>
                <button type="button" className="desktop-panel-quest-open" aria-expanded={open} onClick={onToggle}>
                    <span className="desktop-panel-quest-name">{quest.name}</span>
                    {!hasEye && (
                        <span className="desktop-panel-note">{quest.pins === "done" ? "done" : "no pins"}</span>
                    )}
                    <span aria-hidden="true">{open ? "\u25BE" : "\u25B8"}</span>
                </button>
            </div>
            {open && <Objectives quest={quest} onShowPins={onShowPins} />}
        </div>
    );
}
