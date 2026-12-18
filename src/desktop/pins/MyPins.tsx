import { useMemo } from "react";

import { PinGlyph } from "./PinBadge";
import type { OwnPin } from "./types";
import "./pin-form.css";

const byName = new Intl.Collator(undefined, { numeric: true }).compare; // "Stash 2" before "Stash 10"

type Props = {
    pins: OwnPin[];
    asking: boolean; // for the place of a new pin
    copying?: string | null; // the name of the pin being copied, while its copy's place is asked for
    canMake: boolean; // false while there is no map to click
    onNew: () => void;
    onGiveUp: () => void;
    onGoTo: (id: string) => void;
    onEdit: (id: string) => void;
    onCopy: (id: string) => void;
};

// The player's pins on the shown map.
export default function MyPins({
    pins,
    asking,
    copying = null,
    canMake,
    onNew,
    onGiveUp,
    onGoTo,
    onEdit,
    onCopy,
}: Props) {
    const sorted = useMemo(() => [...pins].sort((a, b) => byName(a.name, b.name) || a.id.localeCompare(b.id)), [pins]);
    return (
        <div className="desktop-my-pins">
            {asking ? (
                <div className="desktop-my-pins-asking">
                    <span role="status">
                        {copying === null
                            ? "Click the map where the pin goes."
                            : `Click the map where the copy of ${copying} goes.`}
                    </span>
                    <button type="button" className="desktop-panel-all" onClick={onGiveUp}>
                        Cancel
                    </button>
                </div>
            ) : (
                <button type="button" className="desktop-panel-all" disabled={!canMake} onClick={onNew}>
                    + New pin
                </button>
            )}
            {sorted.length === 0 && <div className="desktop-panel-note">No pins of your own on this map.</div>}
            {sorted.map(({ id, name, icon, color }) => (
                <div key={id} className="desktop-my-pin">
                    <button type="button" className="desktop-my-pin-name" onClick={() => onGoTo(id)}>
                        <PinGlyph icon={icon} color={color} />
                        <span>{name}</span>
                    </button>
                    <button
                        type="button"
                        className="desktop-panel-icon"
                        aria-label={`Edit ${name}`}
                        onClick={() => onEdit(id)}
                    >
                        ✎
                    </button>
                    <button
                        type="button"
                        className="desktop-panel-icon"
                        aria-label={`Copy ${name}`}
                        title="Copy"
                        disabled={!canMake || asking}
                        onClick={() => onCopy(id)}
                    >
                        ⧉
                    </button>
                </div>
            ))}
        </div>
    );
}
