import type { ReactNode } from "react";

import "./section.css";

type Props = {
    title: string;
    count: string;
    collapsed: boolean;
    // Shows the section open whatever `collapsed` says, and the header can't close it.
    locked?: boolean;
    // Beside the header, outside its button: a click on it doesn't open or close the section.
    action?: ReactNode;
    onToggle: () => void;
    children: ReactNode;
};

// A titled block that opens and closes. A closed one doesn't render its children.
export default function Section({ title, count, collapsed, locked = false, action, onToggle, children }: Props) {
    const open = locked || !collapsed;
    const header = (
        <button
            type="button"
            className="desktop-section-header"
            aria-expanded={open}
            aria-disabled={locked}
            onClick={locked ? undefined : onToggle}
        >
            <span className="desktop-section-arrow" aria-hidden="true">
                {open ? "\u25BE" : "\u25B8"}
            </span>
            <span className="desktop-section-title">{title}</span>
            <span className="desktop-section-count">{count}</span>
        </button>
    );
    return (
        <section className="desktop-section">
            {action ? (
                <div className="desktop-section-head">
                    {header}
                    {action}
                </div>
            ) : (
                header
            )}
            {open ? <div className="desktop-section-body">{children}</div> : null}
        </section>
    );
}
