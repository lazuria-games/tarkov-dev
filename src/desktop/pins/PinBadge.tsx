import { iconOf } from "./pin-icons";

// An icon alone: a sign in the pin's color, an icon of the map as it is.
export function PinGlyph({ icon, color }: { icon: string; color: string }) {
    const shown = iconOf(icon);
    return "path" in shown ? (
        <svg className="desktop-pin-glyph" viewBox="0 0 24 24" aria-hidden="true">
            <path fill={color} d={shown.path} />
        </svg>
    ) : (
        <img className="desktop-pin-glyph" src={shown.image} alt="" />
    );
}

// The icon in its ring, as on the map.
export default function PinBadge({ icon, color }: { icon: string; color: string }) {
    return (
        <span className="desktop-own-pin" style={{ borderColor: color }}>
            <PinGlyph icon={icon} color={color} />
        </span>
    );
}
