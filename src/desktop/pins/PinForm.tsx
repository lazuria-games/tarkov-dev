import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

import { canSave, chooseShape, drawAgain, withFields } from "./draft";
import { floorLabel, floorOf } from "./floors";
import { iconOf, PIN_ICONS } from "./pin-icons";
import PinBadge, { PinGlyph } from "./PinBadge";
import { CUSTOMIZED, type Draft, OPACITY, PIN_GROUPS, type ShapeKind, WIDTH } from "./types";
import "./pin-form.css";

type Props = {
    draft: Draft;
    floors: string[]; // the map's, without its main one
    newRadius: () => number; // of a circle just chosen, in meters
    onChange: (draft: Draft) => void;
    onSave: () => void;
    onCancel: () => void;
    onDelete: () => void;
};

const NAME_LENGTH = 80;

const COLORS = [
    { value: "#ff5a4d", name: "Red" },
    { value: "#ff9d3b", name: "Orange" },
    { value: "#e5e200", name: "Yellow" },
    { value: "#57d26a", name: "Green" },
    { value: "#4dd2ff", name: "Light blue" },
    { value: "#6f8fff", name: "Blue" },
    { value: "#c98bff", name: "Purple" },
    { value: "#ffffff", name: "White" },
];

const SHAPES: { kind: ShapeKind | null; name: string }[] = [
    { kind: null, name: "None" },
    { kind: "line", name: "Line" },
    { kind: "area", name: "Area" },
    { kind: "circle", name: "Circle" },
];

function hintOf({ drawing, pin }: Draft): string {
    if (drawing) {
        const each = drawing.kind === "line" ? "point" : "corner";
        return `Click the map for each ${each}. Double-click to finish. Backspace takes the last one back.`;
    }
    if (!pin.shape) {
        return "";
    }
    return pin.shape.kind === "circle"
        ? "Drag the square to change the size."
        : "Drag a square to move a point, or a dot to add one. Right-click a square to remove it.";
}

// Some fields are a row of buttons: those get their label as a group.
function ButtonsField({ label, className, children }: { label: string; className: string; children: ReactNode }) {
    const id = useId();
    return (
        <div className="desktop-pin-row">
            <div id={id} className="desktop-panel-note">
                {label}
            </div>
            <div role="group" aria-labelledby={id} className={className}>
                {children}
            </div>
        </div>
    );
}

type Option = { value: string; text: string };

function SelectField(props: { label: string; value: string; options: Option[]; onChange: (value: string) => void }) {
    const id = useId();
    return (
        <div className="desktop-pin-row">
            <label htmlFor={id} className="desktop-panel-note">
                {props.label}
            </label>
            <select
                id={id}
                className="desktop-pin-field"
                value={props.value}
                onChange={(event) => props.onChange(event.target.value)}
            >
                {props.options.map(({ value, text }) => (
                    <option key={value} value={value}>
                        {text}
                    </option>
                ))}
            </select>
        </div>
    );
}

type RangeProps = {
    label: string;
    limits: { min: number; max: number };
    value: number;
    unit?: string;
    onChange: (value: number) => void;
};

function RangeField({ label, limits, value, unit = "", onChange }: RangeProps) {
    const id = useId();
    return (
        <div className="desktop-pin-row">
            <div className="desktop-pin-range-label desktop-panel-note">
                <label htmlFor={id}>{label}</label>
                <span aria-hidden="true">{`${value}${unit}`}</span>
            </div>
            <input
                id={id}
                type="range"
                className="desktop-pin-range"
                min={limits.min}
                max={limits.max}
                value={value}
                aria-valuetext={`${value}${unit}`}
                onChange={(event) => onChange(Number(event.target.value))}
            />
        </div>
    );
}

function IconField({ icon, color, onChoose }: { icon: string; color: string; onChoose: (id: string) => void }) {
    const [open, setOpen] = useState(false);
    const changeRef = useRef<HTMLButtonElement>(null);
    const close = () => {
        setOpen(false);
        // The button that had the focus goes away with the icons.
        changeRef.current?.focus();
    };
    // Marked as handled, or the map's editor would give up the whole pin.
    const onKeyDown = (event: KeyboardEvent) => {
        if (open && event.key === "Escape") {
            event.preventDefault();
            close();
        }
    };
    return (
        <div className="desktop-pin-icon-field" onKeyDown={onKeyDown}>
            <ButtonsField label="Icon" className="desktop-pin-icon-row">
                <PinBadge icon={icon} color={color} />
                <button
                    ref={changeRef}
                    type="button"
                    className="desktop-panel-all desktop-pin-button"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    Change…
                </button>
            </ButtonsField>
            {open &&
                PIN_ICONS.map(({ title, icons }) => (
                    <ButtonsField key={title} label={title} className="desktop-pin-icons">
                        {icons.map(({ id, name }) => (
                            <button
                                key={id}
                                type="button"
                                className="desktop-pin-icon"
                                aria-label={name}
                                aria-pressed={id === iconOf(icon).id}
                                title={name}
                                onClick={() => {
                                    onChoose(id);
                                    close();
                                }}
                            >
                                <PinGlyph icon={id} color={color} />
                            </button>
                        ))}
                    </ButtonsField>
                ))}
        </div>
    );
}

function ColorField({ color, onChoose }: { color: string; onChoose: (color: string) => void }) {
    return (
        <ButtonsField label="Color" className="desktop-pin-colors">
            {COLORS.map(({ value, name }) => (
                <button
                    key={value}
                    type="button"
                    className="desktop-pin-color"
                    style={{ backgroundColor: value }}
                    aria-label={name}
                    aria-pressed={value === color}
                    title={name}
                    onClick={() => onChoose(value)}
                />
            ))}
            <input
                type="color"
                className="desktop-pin-color desktop-pin-color-other"
                aria-label="Other color"
                aria-pressed={COLORS.every(({ value }) => value !== color)}
                title="Other color"
                value={color}
                onChange={(event) => onChoose(event.target.value)}
            />
        </ButtonsField>
    );
}

function Fields({ draft, floors, newRadius, onChange, onSave, onCancel, onDelete }: Props) {
    const nameId = useId();
    const { pin, drawing, isNew } = draft;
    const kind = drawing?.kind ?? pin.shape?.kind ?? null;
    const savable = canSave(draft);
    const set = (fields: Parameters<typeof withFields>[1]) => onChange(withFields(draft, fields));

    return (
        <div className="desktop-pin-form">
            <h2 className="desktop-pin-title">{isNew ? "New pin" : "Edit pin"}</h2>
            <div className="desktop-pin-row">
                <label htmlFor={nameId} className="desktop-panel-note">
                    Name
                </label>
                <input
                    id={nameId}
                    type="text"
                    className="desktop-pin-field"
                    autoComplete="off"
                    autoFocus
                    maxLength={NAME_LENGTH}
                    value={pin.name}
                    onChange={(event) => set({ name: event.target.value })}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.nativeEvent.isComposing && savable) onSave();
                    }}
                />
            </div>
            <IconField icon={pin.icon} color={pin.color} onChoose={(icon) => set({ icon })} />
            <SelectField
                label="Group"
                value={pin.group ?? ""}
                options={[
                    { value: "", text: CUSTOMIZED },
                    ...PIN_GROUPS.map((group) => ({ value: group, text: group })),
                ]}
                onChange={(value) => set({ group: PIN_GROUPS.find((group) => group === value) ?? null })}
            />
            {floors.length > 0 && (
                <SelectField
                    label="Floor"
                    value={floorOf(pin, floors) ?? ""}
                    options={[null, ...floors].map((floor) => ({ value: floor ?? "", text: floorLabel(floor) }))}
                    onChange={(value) => set({ floor: value || null })}
                />
            )}
            <ColorField color={pin.color} onChoose={(color) => set({ color })} />
            <ButtonsField label="Shape" className="desktop-pin-shapes">
                {SHAPES.map((shape) => (
                    <button
                        key={shape.name}
                        type="button"
                        className="desktop-pin-shape"
                        aria-pressed={shape.kind === kind}
                        onClick={() => onChange(chooseShape(draft, shape.kind, newRadius()))}
                    >
                        {shape.name}
                    </button>
                ))}
            </ButtonsField>
            {kind && (
                <>
                    <RangeField
                        label="Line width"
                        limits={WIDTH}
                        value={pin.width}
                        onChange={(width) => set({ width })}
                    />
                    <RangeField
                        label="Opacity"
                        limits={OPACITY}
                        value={pin.opacity}
                        unit="%"
                        onChange={(opacity) => set({ opacity })}
                    />
                </>
            )}
            {(kind === "area" || kind === "circle") && (
                <label className="desktop-pin-fill">
                    <input
                        type="checkbox"
                        checked={pin.filled}
                        onChange={(event) => set({ filled: event.target.checked })}
                    />
                    {`Fill the ${kind}`}
                </label>
            )}
            {pin.shape?.kind === "circle" && (
                <div className="desktop-pin-row">{`Radius: ${Math.round(pin.shape.radius)} m`}</div>
            )}
            {(kind === "line" || kind === "area") && (
                <button
                    type="button"
                    className="desktop-panel-all desktop-pin-button"
                    disabled={drawing?.points.length === 0}
                    onClick={() => onChange(drawAgain(draft))}
                >
                    Draw again
                </button>
            )}
            {/* Always there: a screen reader tells only what changes inside it. */}
            <div role="status" className="desktop-pin-hint desktop-panel-note">
                {hintOf(draft)}
            </div>
            <div className="desktop-pin-actions">
                <button type="button" className="desktop-pin-save" disabled={!savable} onClick={onSave}>
                    Save
                </button>
                <button type="button" className="desktop-panel-all desktop-pin-button" onClick={onCancel}>
                    Cancel
                </button>
                {!isNew && (
                    <button
                        type="button"
                        className="desktop-panel-all desktop-pin-button desktop-pin-delete"
                        onClick={onDelete}
                    >
                        Delete
                    </button>
                )}
            </div>
        </div>
    );
}

// The fields of the pin being edited. By the key, another pin opens the form anew: the name gets the
// focus then, and never because the draft changed.
export default function PinForm(props: Props) {
    return <Fields key={props.draft.pin.id} {...props} />;
}
