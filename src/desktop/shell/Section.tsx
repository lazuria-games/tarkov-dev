import type { ReactNode } from "react";

import "./section.css";

type Props = {
    title: string;
    count: string;
    collapsed: boolean;
    // Shows the section open whatever `collapsed` says, and the header can't close it.
    locked?: boolean;
    onToggle: () => void;
    children: ReactNode;
};

// A titled block that opens and closes. A closed one doesn't render its children.
export default function Section({ title, count, collapsed, locked = false, onToggle, children }: Props) {
    const open = locked || !collapsed;
    return (
        <section className="desktop-section">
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
            {open ? <div className="desktop-section-body">{children}</div> : null}
        </section>
    );
}
